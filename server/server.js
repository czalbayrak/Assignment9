import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book, GENRES } from './models/Book.js';
import { translateDbError } from './errors.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from './models/User.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { requestLogger } from './middleware/requestLogger.js';
import { validateId } from './middleware/validateId.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters. Set it in server/.env.');
  process.exit(1);
}

const app = express();

app.use(requestLogger);

app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count', 'Location'] }));

app.use(express.json());

const BCRYPT_COST = 12;

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password must be strings' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Password must be at most 72 bytes' });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = new User({ email, passwordHash });
  await user.save();
  res.status(201).json(user);
});

const DUMMY_HASH = await bcrypt.hash('dummy-password-for-equal-timing', BCRYPT_COST);

function sendInvalidCredentials(res) {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({ error: 'Invalid email or password' });
}

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password must be strings' });
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordMatches) {
    return sendInvalidCredentials(res);
  }

  const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
  res.status(200).json({ token, user });
});

app.use('/api/me', requireAuth);
app.use('/api/books', requireAuth);
app.use('/api/authors', requireAuth);
app.use('/api/stats', requireAuth);

app.get('/api/me', (req, res) => {
  res.status(200).json(req.user);
});

app.get('/api/authors', async (req, res) => {
  const authors = await Author.find().sort({ name: 1 });
  res.status(200).json(authors);
});

app.get('/api/authors/:id', validateId, async (req, res) => {
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: 'Author not found' });
  }
  res.status(200).json(author);
});

app.post('/api/authors', async (req, res) => {
  const { name, born } = req.body ?? {};
  const author = new Author({ name, born });
  await author.save();
  res.status(201).location(`/api/authors/${author.id}`).json(author);
});

app.patch('/api/authors/:id', validateId, requireRole('admin'), async (req, res) => {
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: 'Author not found' });
  }
  const body = req.body ?? {};
  if (body.name !== undefined) author.name = body.name;
  if (body.born !== undefined) author.born = body.born;
  await author.save();
  res.status(200).json(author);
});

app.delete('/api/authors/:id', validateId, requireRole('admin'), async (req, res) => {
  const author = await Author.findById(req.params.id);
  if (!author) {
    return res.status(404).json({ error: 'Author not found' });
  }
  const bookCount = await Book.countDocuments({ author: author._id });
  if (bookCount > 0) {
    return res
      .status(409)
      .json({ error: `Cannot delete this author: they still have ${bookCount} book(s)` });
  }
  await author.deleteOne();
  res.status(204).end();
});

const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseBookQuery(query) {
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string') {
      return { error: `Query parameter "${key}" may only be given once` };
    }
  }

  const filter = {};

  if (query.genre !== undefined) {
    if (!GENRES.includes(query.genre)) {
      return { error: `genre must be one of: ${GENRES.join(', ')}` };
    }
    filter.genre = query.genre;
  }

  if (query.read !== undefined) {
    if (query.read !== 'true' && query.read !== 'false') {
      return { error: 'read must be true or false' };
    }
    filter.read = query.read === 'true';
  }

  if (query.author !== undefined) {
    if (!mongoose.isObjectIdOrHexString(query.author)) {
      return { error: 'author must be a valid id' };
    }
    filter.author = query.author;
  }

  if (query.tag !== undefined) {
    const tag = query.tag.trim().toLowerCase();
    if (tag === '') {
      return { error: 'tag must not be empty' };
    }
    filter.tags = tag;
  }

  if (query.q !== undefined) {
    filter.title = { $regex: escapeRegex(query.q.trim()), $options: 'i' };
  }

  const sortField = query.sort ?? 'createdAt';
  if (!SORT_FIELDS.includes(sortField)) {
    return { error: `sort must be one of: ${SORT_FIELDS.join(', ')}` };
  }

  const order = query.order ?? 'asc';
  if (order !== 'asc' && order !== 'desc') {
    return { error: 'order must be asc or desc' };
  }

  const limit = query.limit === undefined ? 10 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return { error: 'limit must be a whole number from 1 to 50' };
  }

  const page = query.page === undefined ? 1 : Number(query.page);
  if (!Number.isInteger(page) || page < 1) {
    return { error: 'page must be a whole number of 1 or more' };
  }

  const direction = order === 'asc' ? 1 : -1;
  const sort = { [sortField]: direction, _id: direction };

  return { filter, sort, limit, page };
}

app.get('/api/books', async (req, res) => {
  const parsed = parseBookQuery(req.query);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }
  const { filter, sort, limit, page } = parsed;
  filter.owner = req.user._id;

  const [books, total] = await Promise.all([
    Book.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'name'),
    Book.countDocuments(filter),
  ]);

  res.set('X-Total-Count', String(total));
  res.status(200).json(books);
});

app.get('/api/books/:id', validateId, async (req, res) => {
  const book = await Book.findOne({ _id: req.params.id, owner: req.user._id }).populate(
    'author',
    'name'
  );
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  res.status(200).json(book);
});

const BOOK_FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];

const EMPTY_BOOK = {
  title: undefined,
  author: undefined,
  year: undefined,
  genre: 'other',
  read: false,
  rating: null,
  tags: [],
};

function pickBookFields(body) {
  const data = {};
  for (const field of BOOK_FIELDS) {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  }
  return data;
}

async function isUnknownAuthor(authorId) {
  if (authorId === undefined || !mongoose.isObjectIdOrHexString(authorId)) {
    return false;
  }
  const exists = await Author.exists({ _id: authorId });
  return !exists;
}

app.post('/api/books', async (req, res) => {
  const data = pickBookFields(req.body ?? {});
  if (await isUnknownAuthor(data.author)) {
    return res.status(400).json({ error: `Author ${data.author} does not exist` });
  }
  const book = new Book({ ...data, owner: req.user._id });
  await book.save();
  await book.populate('author', 'name');
  res.status(201).location(`/api/books/${book.id}`).json(book);
});

app.put('/api/books/:id', validateId, async (req, res) => {
  const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  const data = pickBookFields(req.body ?? {});
  if (await isUnknownAuthor(data.author)) {
    return res.status(400).json({ error: `Author ${data.author} does not exist` });
  }
  book.set({ ...EMPTY_BOOK, ...data });
  await book.save();
  await book.populate('author', 'name');
  res.status(200).json(book);
});

app.patch('/api/books/:id', validateId, async (req, res) => {
  const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  const data = pickBookFields(req.body ?? {});
  if (await isUnknownAuthor(data.author)) {
    return res.status(400).json({ error: `Author ${data.author} does not exist` });
  }
  book.set(data);
  await book.save();
  await book.populate('author', 'name');
  res.status(200).json(book);
});

app.delete('/api/books/:id', validateId, async (req, res) => {
  const book = await Book.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  res.status(204).end();
});

app.get('/api/stats', async (req, res) => {
  const [totals, genres] = await Promise.all([
    Book.aggregate([
      { $match: { owner: req.user._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          read: { $sum: { $cond: ['$read', 1, 0] } },
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
    Book.aggregate([
      { $match: { owner: req.user._id } },
      { $group: { _id: '$genre', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const summary = totals[0] ?? { total: 0, read: 0, averageRating: null };
  const byGenre = Object.fromEntries(genres.map((g) => [g._id, g.count]));

  res.status(200).json({
    total: summary.total,
    read: summary.read,
    unread: summary.total - summary.read,
    averageRating:
      summary.averageRating === null ? null : Math.round(summary.averageRating * 10) / 10,
    byGenre,
  });
});

app.get('/api/crash', async (req, res) => {
  throw new Error('Deliberate crash to test the error handler');
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  const translated = translateDbError(err);
  if (translated) {
    return res.status(translated.status).json(translated.body);
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

try {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  console.log('Connected to MongoDB');
  await Promise.all([Author.init(), Book.init(), User.init()]);
} catch (err) {
  console.error('Could not connect to MongoDB:', err.message);
  console.error('Is the database running? Try: docker compose up -d');
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`Allowed origin: ${CLIENT_ORIGIN}`);
});
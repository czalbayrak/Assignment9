import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const SEED_PASSWORD = process.env.SEED_PASSWORD;

if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
  console.error('SEED_PASSWORD must be set in server/.env and be at least 8 characters.');
  process.exit(1);
}

const authorsData = [
  { name: 'George Orwell', born: 1903 },
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'Carl Sagan', born: 1934 },
];

try {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  await Book.deleteMany({});
  await Author.deleteMany({});
  await User.deleteMany({});

  await Promise.all([Author.syncIndexes(), Book.syncIndexes(), User.syncIndexes()]);

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);
  const [alice, bob, admin] = await User.insertMany([
    { email: 'alice@example.com', passwordHash },
    { email: 'bob@example.com', passwordHash },
    { email: 'admin@example.com', passwordHash, role: 'admin' },
  ]);

  const authors = await Author.insertMany(authorsData);
  const idOf = (name) => authors.find((a) => a.name === name)._id;

  const booksData = [
    { owner: alice._id, title: '1984', author: idOf('George Orwell'), year: 1949, genre: 'fiction', read: true, rating: 5, tags: ['classic', 'dystopia'] },
    { owner: alice._id, title: 'Animal Farm', author: idOf('George Orwell'), year: 1945, genre: 'fiction', read: true, rating: 4, tags: ['classic', 'satire'] },
    { owner: alice._id, title: 'The Hobbit', author: idOf('J.R.R. Tolkien'), year: 1937, genre: 'fantasy', read: true, rating: 5, tags: ['adventure'] },
    { owner: alice._id, title: 'The Fellowship of the Ring', author: idOf('J.R.R. Tolkien'), year: 1954, genre: 'fantasy' },
    { owner: alice._id, title: 'Dune', author: idOf('Frank Herbert'), year: 1965, genre: 'fiction', tags: ['sci-fi', 'classic'] },
    { owner: bob._id, title: 'Sapiens', author: idOf('Yuval Noah Harari'), year: 2011, genre: 'history', read: true, rating: 4 },
    { owner: bob._id, title: 'Homo Deus', author: idOf('Yuval Noah Harari'), year: 2015, genre: 'non-fiction' },
    { owner: bob._id, title: 'Cosmos', author: idOf('Carl Sagan'), year: 1980, genre: 'science', read: true, rating: 5, tags: ['space'] },
    { owner: bob._id, title: 'Pale Blue Dot', author: idOf('Carl Sagan'), year: 1994, genre: 'science' },
    { owner: bob._id, title: '1984', author: idOf('George Orwell'), year: 1949, genre: 'fiction', read: true, rating: 3 },
  ];

  const books = await Book.insertMany(booksData);
  console.log(
    `Seeded 3 users (alice, bob, ${admin.email}), ${authors.length} authors and ${books.length} books`
  );
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

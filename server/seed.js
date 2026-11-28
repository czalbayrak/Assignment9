import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const authorsData = [
  { name: 'George Orwell', born: 1903 },
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'Carl Sagan', born: 1934 },
];

try {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Author.init();
  await Book.init();

  await Book.deleteMany({});
  await Author.deleteMany({});

  const authors = await Author.insertMany(authorsData);
  const idOf = (name) => authors.find((a) => a.name === name)._id;

  const booksData = [
    { title: '1984', author: idOf('George Orwell'), year: 1949, genre: 'fiction', read: true, rating: 5, tags: ['classic', 'dystopia'] },
    { title: 'Animal Farm', author: idOf('George Orwell'), year: 1945, genre: 'fiction', read: true, rating: 4, tags: ['classic', 'satire'] },
    { title: 'The Hobbit', author: idOf('J.R.R. Tolkien'), year: 1937, genre: 'fantasy', read: true, rating: 5, tags: ['adventure'] },
    { title: 'The Fellowship of the Ring', author: idOf('J.R.R. Tolkien'), year: 1954, genre: 'fantasy' },
    { title: 'Dune', author: idOf('Frank Herbert'), year: 1965, genre: 'fiction', tags: ['sci-fi', 'classic'] },
    { title: 'Sapiens', author: idOf('Yuval Noah Harari'), year: 2011, genre: 'history', read: true, rating: 4 },
    { title: 'Homo Deus', author: idOf('Yuval Noah Harari'), year: 2015, genre: 'non-fiction' },
    { title: 'Cosmos', author: idOf('Carl Sagan'), year: 1980, genre: 'science', read: true, rating: 5, tags: ['space'] },
    { title: 'Pale Blue Dot', author: idOf('Carl Sagan'), year: 1994, genre: 'science' },
  ];

  const books = await Book.insertMany(booksData);
  console.log(`Seeded ${authors.length} authors and ${books.length} books`);
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
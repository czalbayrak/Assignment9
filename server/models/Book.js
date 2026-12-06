import mongoose from 'mongoose';
import { toJSONTransform } from './toJSON.js';

export const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];

const bookSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minLength: [1, 'Title must be at least 1 character'],
      maxLength: [100, 'Title must be at most 100 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'Author is required'],
    },
    year: {
      type: Number,
      required: [true, 'Year is required'],
      min: [1000, 'Year must be 1000 or later'],
      validate: {
        validator: (value) => Number.isInteger(value) && value <= new Date().getFullYear(),
        message: 'Year must be a whole year and not in the future',
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: `Genre must be one of: ${GENRES.join(', ')}`,
      },
      default: 'other',
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      validate: [
        {
          validator: (value) => value === null || Number.isInteger(value),
          message: 'Rating must be a whole number',
        },
        {
          validator: function (value) {
            return value === null || this.read === true;
          },
          message: 'A rating is only allowed when the book is read',
        },
      ],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, 'A tag must be at least 1 character'],
          maxLength: [20, 'A tag must be at most 20 characters'],
        },
      ],
      validate: {
        validator: (tags) => tags.length <= 5,
        message: 'A book can have at most 5 tags',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: toJSONTransform },
  }
);

bookSchema.pre('validate', function () {
  if (this.isModified('read')) {
    this.markModified('rating');
  }
});

bookSchema.index(
  { owner: 1, title: 1, author: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

export const Book = mongoose.model('Book', bookSchema);
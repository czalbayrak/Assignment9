import mongoose from 'mongoose';
import { toJSONTransform } from './toJSON.js';

const authorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minLength: [1, 'Name must be at least 1 character'],
      maxLength: [100, 'Name must be at most 100 characters'],
      unique: true,
    },
    born: {
      type: Number,
      min: [1000, 'Born must be 1000 or later'],
      validate: {
        validator: (value) => Number.isInteger(value) && value <= new Date().getFullYear(),
        message: 'Born must be a whole year and not in the future',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: toJSONTransform },
  }
);

export const Author = mongoose.model('Author', authorSchema);
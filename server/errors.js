import mongoose from 'mongoose';

export function translateDbError(err) {
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) =>
      e instanceof mongoose.Error.CastError ? `${e.path} has an invalid value` : e.message
    );
    return { status: 400, body: { error: 'Validation failed', details } };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, body: { error: `${err.path} has an invalid value` } };
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? {});
    let message = 'Duplicate value';
    if (fields.includes('title')) message = 'A book with this title and author already exists';
    if (fields.includes('name')) message = 'An author with this name already exists';
    if (fields.includes('email')) message = 'An account with this email already exists';
    return { status: 409, body: { error: message } };
  }

  return null;
}
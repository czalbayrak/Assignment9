import mongoose from 'mongoose';

export function validateId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: `"${req.params.id}" is not a valid id` });
  }
  next();
}

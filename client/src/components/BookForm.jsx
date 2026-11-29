import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];
const EMPTY = {
  title: '',
  author: '',
  year: '',
  genre: 'fiction',
  read: false,
  rating: '',
  tags: '',
};

function toFormValues(book) {
  if (!book) return EMPTY;
  return {
    title: book.title,
    author: book.author?.id ?? '',
    year: String(book.year),
    genre: book.genre,
    read: book.read,
    rating: book.rating === null ? '' : String(book.rating),
    tags: book.tags.join(', '),
  };
}

function parseTags(text) {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '');
}

export default function BookForm({ initialBook, authors, onSubmit, onCancel }) {
  const [values, setValues] = useState(toFormValues(initialBook));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function handleChange(e) {
    const { name, type, value, checked } = e.target;
    setValues((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const book = {
      title: values.title,
      author: values.author === '' ? null : values.author,
      year: values.year === '' ? null : Number(values.year),
      genre: values.genre,
      read: values.read,
      rating: values.rating === '' ? null : Number(values.rating),
      tags: parseTags(values.tags),
    };

    try {
      await onSubmit(book);
      if (!initialBook) setValues(EMPTY);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="book-form" onSubmit={handleSubmit}>
      <h2>{initialBook ? `Edit "${initialBook.title}"` : 'Add a book'}</h2>

      <label>
        Title <input name="title" value={values.title} onChange={handleChange} />
      </label>
      <label>
        Author{' '}
        <select name="author" value={values.author} onChange={handleChange}>
          <option value="">Choose an author</option>
          {authors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Year <input name="year" type="number" value={values.year} onChange={handleChange} />
      </label>
      <label>
        Genre{' '}
        <select name="genre" value={values.genre} onChange={handleChange}>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input name="read" type="checkbox" checked={values.read} onChange={handleChange} /> Read
      </label>
      <label>
        Rating{' '}
        <select name="rating" value={values.rating} onChange={handleChange}>
          <option value="">No rating</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tags{' '}
        <input
          name="tags"
          value={values.tags}
          onChange={handleChange}
          placeholder="classic, sci-fi"
        />
      </label>

      <ErrorMessage error={error} />

      <button type="submit" disabled={saving}>
        {saving ? 'Saving...' : initialBook ? 'Save changes' : 'Add book'}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      )}
    </form>
  );
}
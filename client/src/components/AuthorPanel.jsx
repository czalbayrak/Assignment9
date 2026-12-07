import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

export default function AuthorPanel({ authors, isAdmin, onAdd, onRename, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onAdd({ name, born: born === '' ? undefined : Number(born) });
      setName('');
      setBorn('');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleRename(author) {
    const newName = window.prompt(`New name for "${author.name}"`, author.name);
    if (newName === null) return;
    setBusyId(author.id);
    setError(null);
    try {
      await onRename(author, newName);
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(author) {
    if (!window.confirm(`Delete author "${author.name}"?`)) return;
    setBusyId(author.id);
    setError(null);
    try {
      await onDelete(author);
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="authors">
      <form onSubmit={handleSubmit}>
        <label>
          Name <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Born <input type="number" value={born} onChange={(e) => setBorn(e.target.value)} />
        </label>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Add author'}
        </button>
      </form>

      <ErrorMessage error={error} />

      <ul>
        {authors.map((author) => (
          <li key={author.id}>
            {author.name}
            {author.born ? ` (${author.born})` : ''}{' '}
            {isAdmin && (
              <>
                <button onClick={() => handleRename(author)} disabled={busyId === author.id}>
                  Edit
                </button>{' '}
                <button onClick={() => handleDelete(author)} disabled={busyId === author.id}>
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

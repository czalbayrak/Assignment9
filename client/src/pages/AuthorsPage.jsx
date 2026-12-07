import { useEffect, useState } from 'react';
import * as authorsApi from '../api/authors.js';
import AuthorPanel from '../components/AuthorPanel.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import UserBar from '../components/UserBar.jsx';
import { useAuth } from '../AuthContext.jsx';

export default function AuthorsPage() {
  const { user } = useAuth();
  const [authors, setAuthors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function refreshAuthors() {
    try {
      setAuthors(await authorsApi.getAuthors());
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAuthors();
  }, []);

  async function handleAdd(author) {
    await authorsApi.createAuthor(author);
    await refreshAuthors();
  }

  async function handleRename(author, name) {
    await authorsApi.updateAuthor(author.id, { name });
    await refreshAuthors();
  }

  async function handleDelete(author) {
    await authorsApi.deleteAuthor(author.id);
    await refreshAuthors();
  }

  return (
    <main>
      <UserBar />
      <h1>Authors</h1>

      {loading && <p>Loading authors...</p>}
      <ErrorMessage error={error} />

      {!loading && (
        <AuthorPanel
          authors={authors}
          isAdmin={user.role === 'admin'}
          onAdd={handleAdd}
          onRename={handleRename}
          onDelete={handleDelete}
        />
      )}
    </main>
  );
}

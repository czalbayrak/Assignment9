import { useEffect, useState } from 'react';
import * as booksApi from './api/books.js';
import * as authorsApi from './api/authors.js';
import FilterBar from './components/FilterBar.jsx';
import BookList from './components/BookList.jsx';
import BookForm from './components/BookForm.jsx';
import Stats from './components/Stats.jsx';
import AuthorPanel from './components/AuthorPanel.jsx';
import Pagination from './components/Pagination.jsx';
import ErrorMessage from './components/ErrorMessage.jsx';

const PAGE_SIZE = 5;

const INITIAL_FILTERS = {
  q: '',
  genre: '',
  read: '',
  author: '',
  sort: '',
  order: 'asc',
  page: 1,
  limit: PAGE_SIZE,
};

export default function App() {
  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [authors, setAuthors] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [editingBook, setEditingBook] = useState(null);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    booksApi
      .getBooks(filters, controller.signal)
      .then((result) => {
        setBooks(result.books);
        setTotal(result.total);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err);
        setLoading(false);
      });

    return () => controller.abort();
  }, [filters]);

  useEffect(() => {
    refreshStats();
    refreshAuthors();
  }, []);

  async function refreshStats() {
    try {
      setStats(await booksApi.getStats());
    } catch (err) {
      setActionError(err);
    }
  }

  async function refreshAuthors() {
    try {
      setAuthors(await authorsApi.getAuthors());
    } catch (err) {
      setActionError(err);
    }
  }

  function reloadList() {
    setFilters((prev) => ({ ...prev }));
  }

  function goToPage(page) {
    setFilters((prev) => ({ ...prev, page }));
  }

  async function handleAdd(book) {
    await booksApi.createBook(book);
    reloadList();
    await refreshStats();
  }

  async function handleEdit(book) {
    const updated = await booksApi.replaceBook(editingBook.id, book);
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setEditingBook(null);
    await refreshStats();
  }

  async function patch(book, changes) {
    setBusyId(book.id);
    setActionError(null);
    try {
      const updated = await booksApi.patchBook(book.id, changes);
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await refreshStats();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  function handleToggleRead(book) {
    patch(book, { read: !book.read });
  }

  function handleRate(book, rating) {
    patch(book, { rating });
  }

  async function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}"?`)) return;
    setBusyId(book.id);
    setActionError(null);
    try {
      await booksApi.deleteBook(book.id);
      if (books.length === 1 && filters.page > 1) {
        goToPage(filters.page - 1);
      } else {
        reloadList();
      }
      await refreshStats();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddAuthor(author) {
    await authorsApi.createAuthor(author);
    await refreshAuthors();
  }

  async function handleDeleteAuthor(author) {
    await authorsApi.deleteAuthor(author.id);
    await refreshAuthors();
  }

  return (
    <main>
      <h1>Reading List</h1>

      <Stats stats={stats} />

      <AuthorPanel authors={authors} onAdd={handleAddAuthor} onDelete={handleDeleteAuthor} />

      {editingBook ? (
        <BookForm
          key={editingBook.id}
          initialBook={editingBook}
          authors={authors}
          onSubmit={handleEdit}
          onCancel={() => setEditingBook(null)}
        />
      ) : (
        <BookForm authors={authors} onSubmit={handleAdd} />
      )}

      <FilterBar filters={filters} authors={authors} onChange={setFilters} />

      <ErrorMessage error={actionError} />

      {loading && <p>Loading books...</p>}
      {!loading && error && <ErrorMessage error={error} />}
      {!loading && !error && books.length === 0 && <p>No books found.</p>}
      {!loading && !error && books.length > 0 && (
        <>
          <BookList
            books={books}
            busyId={busyId}
            onToggleRead={handleToggleRead}
            onRate={handleRate}
            onEdit={setEditingBook}
            onDelete={handleDelete}
          />
          <Pagination
            page={filters.page}
            limit={filters.limit}
            total={total}
            onPageChange={goToPage}
          />
        </>
      )}
    </main>
  );
}
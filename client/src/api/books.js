import { request } from './request.js';

export async function getBooks(filters = {}, signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== undefined && value !== null) {
      params.set(key, value);
    }
  }
  const query = params.toString();
  const { data, headers } = await request(`/api/books${query ? `?${query}` : ''}`, { signal });
  return { books: data, total: Number(headers.get('X-Total-Count') ?? data.length) };
}

export async function createBook(book) {
  const { data } = await request('/api/books', { method: 'POST', body: book });
  return data;
}

export async function replaceBook(id, book) {
  const { data } = await request(`/api/books/${id}`, { method: 'PUT', body: book });
  return data;
}

export async function patchBook(id, changes) {
  const { data } = await request(`/api/books/${id}`, { method: 'PATCH', body: changes });
  return data;
}

export async function deleteBook(id) {
  await request(`/api/books/${id}`, { method: 'DELETE' });
}

export async function getStats() {
  const { data } = await request('/api/stats');
  return data;
}
import { request } from './request.js';

export async function getAuthors() {
  const { data } = await request('/api/authors');
  return data;
}

export async function createAuthor(author) {
  const { data } = await request('/api/authors', { method: 'POST', body: author });
  return data;
}

export async function deleteAuthor(id) {
  await request(`/api/authors/${id}`, { method: 'DELETE' });
}
export async function updateAuthor(id, changes) {
  const { data } = await request(`/api/authors/${id}`, { method: 'PATCH', body: changes });
  return data;
}

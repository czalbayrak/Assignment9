const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];

export default function FilterBar({ filters, authors, onChange }) {
  function update(field, value) {
    onChange({ ...filters, [field]: value, page: 1 });
  }

  return (
    <div className="filter-bar">
      <input
        type="search"
        placeholder="Search title"
        value={filters.q}
        onChange={(e) => update('q', e.target.value)}
      />

      <select value={filters.genre} onChange={(e) => update('genre', e.target.value)}>
        <option value="">All genres</option>
        {GENRES.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>

      <select value={filters.read} onChange={(e) => update('read', e.target.value)}>
        <option value="">Read and unread</option>
        <option value="true">Read</option>
        <option value="false">Unread</option>
      </select>

      <select value={filters.author} onChange={(e) => update('author', e.target.value)}>
        <option value="">All authors</option>
        {authors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>

      <select value={filters.sort} onChange={(e) => update('sort', e.target.value)}>
        <option value="">Date added</option>
        <option value="title">Title</option>
        <option value="year">Year</option>
        <option value="rating">Rating</option>
      </select>

      <select value={filters.order} onChange={(e) => update('order', e.target.value)}>
        <option value="asc">Ascending</option>
        <option value="desc">Descending</option>
      </select>
    </div>
  );
}
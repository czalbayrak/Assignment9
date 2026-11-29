export default function Pagination({ page, limit, total, onPageChange }) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
  
    return (
      <div className="pagination">
        <button onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
          Previous
        </button>
        <span>
          {' '}
          Page {page} of {totalPages} ({total} books){' '}
        </span>
        <button onClick={() => onPageChange(page + 1)} disabled={page >= totalPages}>
          Next
        </button>
      </div>
    );
  }
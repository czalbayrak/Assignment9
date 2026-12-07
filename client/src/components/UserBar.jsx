import { NavLink } from 'react-router';
import { useAuth } from '../AuthContext.jsx';

export default function UserBar() {
  const { user, logout } = useAuth();

  return (
    <header className="user-bar">
      <nav>
        <NavLink to="/" end>
          Books
        </NavLink>{' '}
        <NavLink to="/authors">Authors</NavLink>
      </nav>
      <span>
        Signed in as <strong>{user.email}</strong> ({user.role})
      </span>{' '}
      <button type="button" onClick={() => logout()}>
        Log out
      </button>
    </header>
  );
}

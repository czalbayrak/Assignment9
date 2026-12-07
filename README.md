# Reading List – Assignment 11 (users, JWT and roles)

The Reading List app is now **multi-user**. People register and log in, the API recognises them through a **JSON Web Token** sent in an `Authorization: Bearer` header, every user works only with **their own books**, and changing or deleting authors is reserved for **administrators**. Data is stored in MongoDB (Docker Compose) and accessed with Mongoose; passwords are hashed with **bcrypt** and tokens are signed with **jsonwebtoken**.

## How to install and run

### Requirements

- Node.js (current LTS or newer) and npm
- Docker Desktop (must be running)

### 1. Database

From the repository root:

```bash
docker compose up -d      # MongoDB (mongo:8.0.4) on 127.0.0.1:27017, data in the named volume mongo-data
docker compose ps
```

### 2. Server (port 3000)

```bash
cd server
npm install
cp .env.example .env      # then fill in the values (see below)
npm run seed              # empties books, authors and users; creates 3 users, 5 authors, 10 books
npm run seed-admin        # optional: creates (or replaces) the administrator from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev               # or: npm start
```

| Variable | Example / default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port of the API |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The only origin allowed by CORS |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `JWT_SECRET` | *(no default)* | Secret used to sign the tokens. **At least 32 characters**, otherwise the server prints a message and exits before listening |
| `JWT_EXPIRES_IN` | `1h` | Lifetime of a token (any value `jsonwebtoken` accepts, for example `15m`, `1h`, `10s`) |
| `SEED_PASSWORD` | *(no default)* | Password given to every user created by `npm run seed` (at least 8 characters) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | *(no default)* | Used by `npm run seed-admin` |

`.env.example` contains `JWT_SECRET=change-me` on purpose: it is shorter than 32 characters, so a copied example file cannot start the server until a real secret is set. Generate one with Node's `crypto` module:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

`.env` is listed in `.gitignore` and is never committed. All scripts load it with `node --env-file=.env` (no `dotenv`).

**Accounts after `npm run seed`** (password = `SEED_PASSWORD`): `alice@example.com` (user, 5 books), `bob@example.com` (user, 5 books) and `admin@example.com` (admin). Administrator accounts are created **only** by the seed scripts, never through the API.

### 3. Client (port 5173)

```bash
cd client
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3000
npm run dev
```

Open http://localhost:5173. The client must run on port 5173, because that is the only origin the server accepts.

## File organization

```
/
├─ compose.yaml
├─ server/
│   ├─ models/
│   │   ├─ toJSON.js            shared toJSON transform (_id → id, removes __v and passwordHash)
│   │   ├─ User.js              email (unique, lower case), passwordHash (select: false), role
│   │   ├─ Author.js
│   │   └─ Book.js              owner (ref User), unique index on { owner, title, author }
│   ├─ middleware/
│   │   ├─ auth.js              requireAuth, requireRole
│   │   ├─ requestLogger.js     method, URL, status, duration
│   │   └─ validateId.js        400 for a malformed :id
│   ├─ errors.js                translateDbError: ValidationError/CastError → 400, 11000 → 409
│   ├─ server.js                Express app: middleware order, routes, error handling
│   ├─ seed.js                  npm run seed
│   ├─ seed-admin.js            npm run seed-admin
│   └─ .env.example
├─ client/
│   ├─ src/
│   │   ├─ api/
│   │   │   ├─ request.js       shared fetch helper: Bearer header, unauthorized handler
│   │   │   ├─ auth.js          login, register, getMe
│   │   │   ├─ books.js
│   │   │   └─ authors.js
│   │   ├─ pages/
│   │   │   ├─ LoginPage.jsx    login / register toggle
│   │   │   ├─ BooksPage.jsx    the books list, forms, filters, paging, statistics
│   │   │   └─ AuthorsPage.jsx  authors; edit/delete only for admins
│   │   ├─ components/          AuthorPanel, BookForm, BookItem, BookList, ErrorMessage, FilterBar, Pagination, Stats, UserBar
│   │   ├─ AuthContext.jsx      AuthProvider + useAuth: user, token, login, register, logout
│   │   ├─ ProtectedRoute.jsx   redirects to /login and back to the requested page
│   │   ├─ App.jsx              routes: /login, /, /authors
│   │   └─ main.jsx             BrowserRouter + AuthProvider
│   └─ .env.example
└─ README.md
```

## Middleware order

In `server.js` the middleware is registered in this order, each for one reason:

1. **`requestLogger`** – first, so every request is logged, including the ones that end early (401, 404, malformed JSON). It logs only method, URL, status and duration when the response finishes, never a body or the `Authorization` header.
2. **`cors({ origin: CLIENT_ORIGIN })`** – before any authentication, so the browser's `OPTIONS` preflight is answered without a token.
3. **`express.json()`** – parses bodies for all routes; a malformed body goes straight to the error handler as a 400.
4. **Public routes** `POST /api/auth/register` and `POST /api/auth/login` – registered before `requireAuth`, because they must work without a token.
5. **`requireAuth` on path prefixes** (`/api/me`, `/api/books`, `/api/authors`, `/api/stats`) – every route under these prefixes, including routes added later, is protected automatically.
6. **Routes**, with **`validateId`** on every `:id` route and **`requireRole('admin')`** after it on `PATCH` and `DELETE /api/authors/:id` (it needs `req.user`, which `requireAuth` set).
7. **404 fallback** for unknown `/api` routes – after all routes, so it only catches what nothing else matched.
8. **Error-handling middleware** (four parameters) – last: malformed JSON → 400, database errors through `translateDbError`, anything else → logged and answered with a generic 500.

## API and authorization

| Route | Who | Notes |
| --- | --- | --- |
| `POST /api/auth/register` | public | `201` with the user (no hash); `400` invalid email/password; `409` duplicate email (unique index); any `role` in the body is ignored |
| `POST /api/auth/login` | public | `200` with `{ token, user }`; `400` missing or non-string fields; `401` + `WWW-Authenticate: Bearer` with the same message for an unknown email and a wrong password |
| `GET /api/me` | authenticated | the user the token belongs to |
| `GET/POST /api/books`, `GET/PUT/PATCH/DELETE /api/books/:id` | authenticated, **owner only** | every query includes `owner: req.user._id`; another user's book is a `404`, exactly like a missing one; the owner is always taken from the token |
| `GET /api/stats` | authenticated | computed only from the caller's own books (`$match: { owner }`) |
| `GET /api/authors`, `GET /api/authors/:id`, `POST /api/authors` | authenticated | authors are shared |
| `PATCH /api/authors/:id`, `DELETE /api/authors/:id` | **admin only** | `403` for other roles; deleting an author who still has books of **any** user is a `409` |

The token is signed with **HS256**, contains only `sub` (the user id) and `role` (plus the standard `iat`/`exp` added by `jsonwebtoken`), expires after `JWT_EXPIRES_IN`, and is verified with `algorithms: ['HS256']`. `401` covers a missing, malformed, tampered or expired token and a token whose user no longer exists; a database error while loading the user is passed on with `next(err)` and ends as a `500`.

`GET /api/books` still supports the query options of Assignment 10 (`genre`, `read`, `author`, `tag`, `q`, `sort`, `order`, `limit`, `page`, `X-Total-Count`).

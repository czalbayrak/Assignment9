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


## Testing evidence (curl)

All requests were made with `curl --include` right after `npm run seed`. The tokens in the commands are real tokens of the seeded users (they expire after one hour); the seed password is replaced by `<SEED_PASSWORD>`.

**How the special tokens were produced:**
- **Tampered token:** I took Alice's valid token, decoded the middle part (the payload, Base64URL), changed `"role":"user"` to `"role":"admin"`, encoded it again and put the token back together with the **original** signature.
- **Expired token:** I signed a token for Alice with the same secret and `expiresIn: '1s'` (with `jwt.sign` in a one-line Node script), waited two seconds and sent it.

### 201 – register (the response contains no hash)

```
$ curl -i -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"  New.User@Example.com ","password":"password123"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 156
ETag: W/"9c-1GC+GxuBHs0Occ6u0horiJ76RNg"
Date: Mon, 07 Dec 2026 17:31:21 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"new.user@example.com","role":"user","createdAt":"2026-12-07T17:31:21.383Z","updatedAt":"2026-12-07T17:31:21.383Z","id":"6b16ed69a54c9adf63a6e9fe"}
```

### 201 – register with an extra "role": "admin" (still a normal user)

```
$ curl -i -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"sneaky@example.com","password":"password123","role":"admin"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 154
ETag: W/"9a-fovaHahsMmtLKZn4DG64COlte8M"
Date: Mon, 07 Dec 2026 17:31:21 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"sneaky@example.com","role":"user","createdAt":"2026-12-07T17:31:21.646Z","updatedAt":"2026-12-07T17:31:21.646Z","id":"6b16ed69a54c9adf63a6e9ff"}
```

### 409 – duplicate email (different case)

```
$ curl -i -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"NEW.USER@example.com","password":"password123"}'
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 53
ETag: W/"35-NOQPYJ3cv7c3StACFp1g1xDrMhw"
Date: Mon, 07 Dec 2026 17:31:21 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"An account with this email already exists"}
```

### 400 – invalid email

```
$ curl -i -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"not-an-email","password":"password123"}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 79
ETag: W/"4f-EU9JrNz6B68K6IJU7+m7TtYIBuI"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Email must be a valid email address"]}
```

### 400 – password too short

```
$ curl -i -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"short@example.com","password":"short"}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 50
ETag: W/"32-yKPTcGY2No8Bdpwo3cggLrytjXk"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Password must be at least 8 characters"}
```

### 200 – login

```
$ curl -i -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"ALICE@example.com","password":"<SEED_PASSWORD>"}'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 364
ETag: W/"16c-dzva3OKaK5dblhWbpfdg/jeitjY"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY4MiwiZXhwIjoxNzk2NjY4MjgyfQ.RbTO2C9lU6iz_GFzxUGk0lkdw058_Fmx5MbrQQ_YBUk","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T17:31:17.899Z","updatedAt":"2026-12-07T17:31:17.899Z","id":"6b16ed65559b930208a7a117"}}
```

### 401 – wrong password

```
$ curl -i -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"alice@example.com","password":"wrong-password"}'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

### 401 – unknown email (looks exactly like the wrong password)

```
$ curl -i -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"nobody@example.com","password":"wrong-password"}'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

### 200 – GET /api/me

```
$ curl -i localhost:3000/api/me -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 153
ETag: W/"99-sRV2EkSauY8xGHAwkcDuQWtQV7o"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T17:31:17.899Z","updatedAt":"2026-12-07T17:31:17.899Z","id":"6b16ed65559b930208a7a117"}
```

### 401 – GET /api/me without a token

```
$ curl -i localhost:3000/api/me
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 401 – tampered token (role changed to admin, signature unchanged)

```
$ curl -i -X DELETE localhost:3000/api/authors/6b16ed65559b930208a7a11e -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3OTY2NjQ2NzgsImV4cCI6MTc5NjY2ODI3OH0.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 401 – expired token (signed with expiresIn: '1s', used 2 seconds later)

```
$ curl -i localhost:3000/api/me -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OSwiZXhwIjoxNzk2NjY0NjgwfQ.Jb0HBswXM11xJI2Zqi4ODIH46ALNvkuryBc0BoZgbLc'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 200 – Alice reads her own book

```
$ curl -i localhost:3000/api/books/6b16ed65559b930208a7a121 -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 308
ETag: W/"134-zpB8nZ9/cdNhXp05W8fJ5qSMOJE"
Date: Mon, 07 Dec 2026 17:31:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"owner":"6b16ed65559b930208a7a117","title":"The Hobbit","author":{"name":"J.R.R. Tolkien","id":"6b16ed65559b930208a7a11b"},"year":1937,"genre":"fantasy","read":true,"rating":5,"tags":["adventure"],"createdAt":"2026-12-07T17:31:17.912Z","updatedAt":"2026-12-07T17:31:17.912Z","id":"6b16ed65559b930208a7a121"}
```

### 404 – Bob asks for Alice's book

```
$ curl -i localhost:3000/api/books/6b16ed65559b930208a7a121 -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTgiLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.Br6ribH7ejxbBupX09dhbNGfVPBtP-r5w7NNfmUqkGA'
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### 201 – a book created with "owner" set to Bob's id in the body (owner is still Alice: 6b16ed65559b930208a7a117)

```
$ curl -i -X POST localhost:3000/api/books -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24' -H 'Content-Type: application/json' -d '{"title":"Brave New World","author":"6b16ed65559b930208a7a11a","year":1932,"owner":"6b16ed65559b930208a7a118"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b16ed6ba54c9adf63a6ea02
Content-Type: application/json; charset=utf-8
Content-Length: 303
ETag: W/"12f-zB7sd0j01uipKeKSaCnWT9/OILc"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"owner":"6b16ed65559b930208a7a117","title":"Brave New World","author":{"name":"George Orwell","id":"6b16ed65559b930208a7a11a"},"year":1932,"genre":"other","read":false,"rating":null,"tags":[],"createdAt":"2026-12-07T17:31:23.019Z","updatedAt":"2026-12-07T17:31:23.019Z","id":"6b16ed6ba54c9adf63a6ea02"}
```

### 403 – a normal user deletes an author

```
$ curl -i -X DELETE localhost:3000/api/authors/6b16ed65559b930208a7a11e -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24'
HTTP/1.1 403 Forbidden
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 49
ETag: W/"31-tOIbbMEhPTFcjU/BM6gto+l5irk"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"You do not have permission to do this"}
```

### 409 – the administrator deletes an author who still has books (Carl Sagan has two of Bob's books)

```
$ curl -i -X DELETE localhost:3000/api/authors/6b16ed65559b930208a7a11e -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTkiLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3OTY2NjQ2NzgsImV4cCI6MTc5NjY2ODI3OH0.MPyYGHw-6DZ48xry63rlFtkTK2j_P0gJ7txhjr4IuZo'
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 64
ETag: W/"40-6szsGMXdqBpxlemSC5fMXSxMt4o"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete this author: they still have 2 book(s)"}
```

### 204 – the administrator deletes an author without books

```
$ curl -i -X DELETE localhost:3000/api/authors/6b16ed6ba54c9adf63a6ea03 -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTkiLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3OTY2NjQ2NzgsImV4cCI6MTc5NjY2ODI3OH0.MPyYGHw-6DZ48xry63rlFtkTK2j_P0gJ7txhjr4IuZo'
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

### 200 – GET /api/stats for Alice

```
$ curl -i localhost:3000/api/stats -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTciLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.UfpS3h0ZhiNQ0S5uiz3t9KyPUNu7GrPGTCku-q4-R24'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 97
ETag: W/"61-GhHM7pEuYHAbeMsWqeIivK4Z8Yo"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":6,"read":3,"unread":3,"averageRating":4.7,"byGenre":{"fantasy":2,"fiction":3,"other":1}}
```

### 200 – GET /api/stats for Bob

```
$ curl -i localhost:3000/api/stats -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjE2ZWQ2NTU1OWI5MzAyMDhhN2ExMTgiLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY2NDY3OCwiZXhwIjoxNzk2NjY4Mjc4fQ.Br6ribH7ejxbBupX09dhbNGfVPBtP-r5w7NNfmUqkGA'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 113
ETag: W/"71-HMWWYFB5Xq+maSi20D8nn1/+wv0"
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":5,"read":3,"unread":2,"averageRating":4,"byGenre":{"fiction":1,"history":1,"non-fiction":1,"science":2}}
```

## Preflight evidence

Screenshot of Chrome's **Network** tab (filter `books`) after reloading the books page while logged in as Alice:

![Preflight in the Network tab](docs/preflight-network-tab.png)

For `GET /api/books?...` the browser first sends an **`OPTIONS`** request (type **preflight**) and only then the real request (type **fetch**). The preflight is needed because the call is cross-origin (5173 → 3000) and carries the non-simple `Authorization` header. The preflight itself carries **no** token; it has `Origin: http://localhost:5173`, `Access-Control-Request-Method: GET` and `Access-Control-Request-Headers: authorization`, and the server answers **204** with `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE` and `Access-Control-Allow-Headers: authorization`. Those headers are what allow the browser to send the real `GET` with the token (here answered `304`, because the list had not changed since the last load). The first preflight/fetch pair in the screenshot is shown as **canceled**: in development React's `StrictMode` runs the effect twice, and the cleanup of the first run aborts its request with the `AbortController`. The same preflight reproduced with curl:

```
$ curl -i -X OPTIONS localhost:3000/api/books -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization'
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Length: 0
Date: Mon, 07 Dec 2026 17:31:23 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

## mongosh evidence

Run inside the container: `docker compose exec mongo mongosh readinglist`.

### `db.users.findOne()`

```
$ docker compose exec -T mongo mongosh readinglist --quiet --eval 'db.users.findOne()'
{
  _id: ObjectId('6b16ed65559b930208a7a117'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$mZDeGY0rWCJNv4Edh.NjO.vaLVDEz1qKelkZibUgZ.dvmzGdNl4Ka',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-07T17:31:17.899Z'),
  updatedAt: ISODate('2026-12-07T17:31:17.899Z')
}
```

A user document stores the `email` (already trimmed and in lower case), the `role` and only a **bcrypt hash** of the password in `passwordHash`. The hash starts with `$2b$12$`: the bcrypt version, the cost factor 12, then 22 characters of random salt and the hash itself. There is **no** `password` field, so the real password is not stored anywhere. Because of `select: false` and the `toJSON` transform this field never appears in an API response.

### `db.books.findOne()`

```
$ docker compose exec -T mongo mongosh readinglist --quiet --eval 'db.books.findOne()'
{
  _id: ObjectId('6b16ed65559b930208a7a11f'),
  owner: ObjectId('6b16ed65559b930208a7a117'),
  title: '1984',
  author: ObjectId('6b16ed65559b930208a7a11a'),
  year: 1949,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'classic', 'dystopia' ],
  __v: 0,
  createdAt: ISODate('2026-12-07T17:31:17.912Z'),
  updatedAt: ISODate('2026-12-07T17:31:17.912Z')
}
```

The book stores its **owner** and its **author** only as ObjectId references: `owner` is the `_id` of Alice in the `users` collection (the same value as in the document above) and `author` is the `_id` of George Orwell in `authors`. The API never takes the owner from the request body; it is set from `req.user._id`, and every book query filters on it.

## Reasoning questions

**1. Order.** *Experiment:* I built two small Express apps, one with `cors` before an auth check and one with `cors` after it, and sent the same `OPTIONS` preflight the browser sends (`Origin: http://localhost:5173`, `Access-Control-Request-Headers: authorization`). With `cors` first the answer was `204` with `Access-Control-Allow-Origin: http://localhost:5173` and `Access-Control-Allow-Headers: authorization`; with `cors` after the auth check it was `401` with **no** CORS headers at all. The **preflight** fails first, because a browser never sends the `Authorization` header (or any token) on a preflight, so `requireAuth` rejects it before `cors` can answer. In the browser this appears in the console as a CORS error ("blocked by CORS policy: Response to preflight request doesn't pass access control check: No 'Access-Control-Allow-Origin' header…"), and the real request is never sent.

**2. Hashing.** SHA-256 is designed to be **fast** (a GPU can compute billions per second) and has no built-in salt, so leaked password hashes can be guessed very quickly; bcrypt adds a random salt to every hash and is **deliberately slow**, with an adjustable cost. *Experiment* on my MacBook: cost 10 took **70 ms**, cost 12 took **252 ms** and cost 14 took **990 ms**, so every +2 makes it about four times slower. For an attacker, cost 14 means roughly 14 times fewer guesses per second than cost 10. For my login route it means every login (and every registration) uses about a second of CPU, which users would notice and which makes the server easier to overload, so I chose cost **12** (about a quarter of a second).

**3. Tampering.** *Experiment:* I decoded Alice's token, changed `"role":"user"` to `"role":"admin"` in the payload, encoded it again and kept the original signature. The API answered `401 Authentication required`: `jwt.verify` threw `JsonWebTokenError: invalid signature`, because the signature is an HMAC of the header **and** the payload with my secret, so it no longer matches the changed payload. `jwt.decode` on the same token simply returned the payload with `role: 'admin'` without checking anything. That is why it is unsafe for decisions: anyone can write any payload, and only the signature check proves the server created it.

**4. Status codes.** **401:** `GET /api/me` without a token – we do not know who is asking, so `403` (which means "I know you, but you may not") and `404` (the route exists) would both be wrong. **403:** Alice (a `user`) deletes an author – she is correctly logged in, so `401` would wrongly tell the client to log in again, and the author exists, so `404` would be false; she is simply not allowed. **404:** Bob asks for Alice's book – Bob is authenticated, so `401` is wrong, and `403` would confirm that a book with this id exists; answering exactly like a missing book reveals nothing about other users' data.

**5. Login messages.** *Experiment:* I sent a wrong password for `alice@example.com` and a login for the unknown `nobody@example.com`, five times each. Both always returned `401`, the same body `{"error":"Invalid email or password"}` and the same `WWW-Authenticate: Bearer` header, and both took the same time (**247–255 ms**), because for an unknown email the server still runs `bcrypt.compare` against a dummy hash. What can still leak which emails exist is the **registration** route, which must answer `409 An account with this email already exists`, and in theory very small timing differences (the database lookup) or the absence of rate limiting, which lets an attacker try many emails.

**6. Logout.** *Experiment:* I logged in as Alice, kept the token, and after the client-side logout sent the same token to `GET /api/me`: it still answered **200**. Logging out in the client only removes the token from `localStorage` and never tells the server; the server keeps no sessions and accepts any correctly signed token until its `exp` (one hour later). To really invalidate it the server would need state: for example a deny-list of revoked token ids (`jti`) kept until they expire, a "token version" on the user that is increased on logout and checked in `requireAuth`, or very short-lived access tokens combined with refresh tokens that the server can revoke.

**7. Token storage.** The client keeps the token (and the user object, nothing else) in **`localStorage`** under the key `readingListSession`, so it survives a reload. The risk is **XSS**: any script that manages to run on the page can read `localStorage` and steal the token, which is why the client never inserts user text as HTML (React escapes it). In an **`httpOnly` cookie** JavaScript could not read the token at all, so XSS could no longer steal it; but the browser would then send the cookie automatically with every request, which brings **CSRF** (another site making requests with the user's cookie), so you need `SameSite` cookies or CSRF tokens, and CORS has to allow credentials.

## Self-study notes

- **bcrypt's 72-byte limit.** bcrypt is built on the Blowfish key setup, which only uses the first **72 bytes** of the input; anything after that is silently ignored, so two long passwords with the same first 72 bytes would hash the same. The limit is in **bytes**, not characters: `ş` takes 2 bytes in UTF-8 and an emoji 4. The register route (and `seed-admin.js`) therefore checks `Buffer.byteLength(password, 'utf8') <= 72` and answers `400` instead of accepting a password that would be cut.
- **Removing the timing difference.** At start-up the server hashes a fixed dummy password once (`DUMMY_HASH`). When the email is unknown, login still runs `bcrypt.compare(password, DUMMY_HASH)`, so both failure paths spend the same ~250 ms on bcrypt (see question 5).
- **A strong random secret.** `crypto.randomBytes(48).toString('hex')` gives 48 random bytes (384 bits) as 96 hex characters. The server refuses to start when `JWT_SECRET` is missing or shorter than 32 characters, and `.env.example` deliberately contains a too-short placeholder.
- **`jwt.verify` options and errors.** `algorithms: ['HS256']` pins the algorithm, so a token that claims another algorithm (for example `none`) is rejected. `jwt.verify` throws `TokenExpiredError` (it has `expiredAt`) when `exp` has passed, `JsonWebTokenError` for an invalid signature, a malformed token or a wrong algorithm, and `NotBeforeError` for `nbf`. `requireAuth` turns all of them into the same generic `401`. `jwt.sign` adds `iat`, and `exp` from `expiresIn`.
- **`WWW-Authenticate`.** HTTP says a `401` response must include a `WWW-Authenticate` header that tells the client which authentication scheme to use, here `Bearer`. My API sends it on every `401` (missing, invalid or expired token, failed login), and not on `403`, because there the client is already authenticated.
- **Producing an expired token.** I signed a token with the same secret and `expiresIn: '1s'` in a one-line Node script and used it two seconds later (`401`). Another way is to start the server with `JWT_EXPIRES_IN=10s` and wait.
- **Refresh tokens (explained only).** Instead of one long-lived token, the server gives a **short-lived access token** (for example 15 minutes) and a **long-lived refresh token**, usually in an `httpOnly` cookie. When the access token expires, the client calls a refresh endpoint to get a new one. Because refresh tokens are stored on the server, they can be revoked (real logout) and rotated on every use, while stolen access tokens are only useful for a few minutes.
- `bcrypt` installed without problems on my Mac, so I did not need `bcryptjs`.

## Challenges

- **The new unique index did not replace the old one.** After changing the book index to `{ owner, title, author }`, MongoDB still had the old `title_1_author_1` index, so the same title could not exist for two users. `Model.init()` only creates indexes and never drops old ones; I added `syncIndexes()` to `seed.js`, which removes indexes that are no longer in the schema.
- **Small file and paste mistakes.** I first created `User.js` in `server/` instead of `server/models/` (`ERR_MODULE_NOT_FOUND`) and once pasted the register route twice (`Identifier 'BCRYPT_COST' has already been declared`). The error messages showed the exact path or name each time.
- **"Empty" curl output.** A test with `curl -s` printed nothing; with `curl -i` it showed `Couldn't connect to server` – the API was not running. I learned that `-s` hides connection errors.
- **The preflight was invisible in Safari.** Safari's Web Inspector does not list `OPTIONS` preflight requests, so I used Chrome's Network tab for the screenshot.

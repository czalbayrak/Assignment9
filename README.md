# Reading List – Assignment 10 (MongoDB + Mongoose)

The Reading List app from Assignment 9, now with a real database. Books and authors are stored in **MongoDB** (run locally with **Docker Compose**) and accessed with **Mongoose**. Every book references an author, and the React client can manage authors, tags and pages.

## How to install and run

### Requirements

- Node.js (current LTS or newer) and npm
- Docker Desktop (must be running)

### 1. Database (MongoDB in Docker)

From the repository root:

```bash
docker compose up -d    
docker compose ps

```

- The data is kept in the named volume `mongo-data`.
- `docker compose down` stops the container and **keeps** the data; `docker compose down -v` also **deletes** the volume.
- The image is pinned to `mongo:8.0.4` (still major version 8). See *Challenges* for the reason.

### 2. Server (port 3000)

```bash
cd server
npm install
cp .env.example .env
npm run seed     
npm run dev      
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port of the API |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The only origin allowed by CORS |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |

The scripts load `.env` with `node --env-file=.env`. The server **connects to MongoDB before it listens** and waits for the model indexes (`Model.init()`). If MongoDB cannot be reached within 5 seconds (`serverSelectionTimeoutMS`), it prints a clear message and exits with code 1.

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
├─ compose.yaml              MongoDB service (mongo:8.0.4, 127.0.0.1:27017, named volume)
├─ server/
│   ├─ models/
│   │   ├─ toJSON.js         shared toJSON transform (_id → id, no __v)
│   │   ├─ Author.js         Author schema and model (unique name)
│   │   └─ Book.js           Book schema and model (author reference, rating rule, tags, unique title+author index)
│   ├─ errors.js             translateDbError: ValidationError/CastError → 400, 11000 → 409
│   ├─ server.js             Express app: routes, query parsing, error middleware, connect-before-listen
│   ├─ seed.js               npm run seed
│   └─ .env.example
├─ client/
│   ├─ src/
│   │   ├─ api/
│   │   │   ├─ request.js    shared fetch helper (returns data + headers, errors carry status and details)
│   │   │   ├─ books.js      books and stats requests (reads X-Total-Count)
│   │   │   └─ authors.js    authors requests
│   │   ├─ components/       AuthorPanel, BookForm, BookItem, BookList, ErrorMessage, FilterBar, Pagination, Stats
│   │   ├─ App.jsx           state, data loading, handlers
│   │   └─ main.jsx
│   └─ .env.example
└─ README.md
```

`booksStore.js` and `validate.js` from Assignment 9 were removed. Their work now belongs to the Mongoose models and the routes.

## API

All error responses have the shape `{ "error": "message" }`. A validation failure also has `"details": [ ... ]` with one message per failing field.

### Authors

| Method and path | Success | Errors |
| --- | --- | --- |
| `GET /api/authors` (sorted by name) | 200 | — |
| `GET /api/authors/:id` | 200 | 400, 404 |
| `POST /api/authors` | 201 + `Location` | 400, 409 |
| `PATCH /api/authors/:id` | 200 | 400, 404, 409 |
| `DELETE /api/authors/:id` (only if the author has no books) | 204 | 400, 404, 409 |

### Books

| Method and path | Success | Errors |
| --- | --- | --- |
| `GET /api/books` (query options below) | 200 + `X-Total-Count` | 400 |
| `GET /api/books/:id` (author populated) | 200 | 400, 404 |
| `POST /api/books` | 201 + `Location` | 400, 409 |
| `PUT /api/books/:id` (complete body, omitted optional fields return to defaults) | 200 | 400, 404, 409 |
| `PATCH /api/books/:id` (only the fields sent) | 200 | 400, 404, 409 |
| `DELETE /api/books/:id` | 204 | 400, 404 |

### Query options for `GET /api/books`

`genre`, `read` (`true`/`false`), `author` (author id), `tag`, `q` (case-insensitive text in the title, escaped before building the regular expression), `sort` (`title`, `year`, `rating`, `createdAt`; default `createdAt`), `order` (`asc`/`desc`), `limit` (1–50, default 10) and `page` (default 1). An invalid or repeated parameter is a 400. The body is an array; the total number of matching books (same filter, before paging) is in the `X-Total-Count` header. The page query and the count run at the same time with `Promise.all`.

**Books without a rating when sorting by `rating`:** MongoDB treats `null` as **smaller than every number**, so with `order=asc` the unrated books come **first**, and with `order=desc` they come **last**. Ties (including all the `null` ratings) are ordered by `_id`, so the order stays stable from page to page.

### Statistics

`GET /api/stats` returns `total`, `read`, `unread`, `averageRating` (`null` when no book is rated) and `byGenre` (only genres with at least one book). The values are computed by MongoDB with the aggregation pipeline on every request.
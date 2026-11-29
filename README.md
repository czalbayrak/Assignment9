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

## Testing evidence (curl)

All requests were made with `curl -i`, in this order, right after `npm run seed`. The ids come from that seed.

### 200 – list with genre + sort + order + limit (see X-Total-Count)

```
$ curl -i 'localhost:3000/api/books?genre=fiction&sort=year&order=desc&limit=2'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 3
Content-Type: application/json; charset=utf-8
Content-Length: 555
ETag: W/"22b-GyNp5EgiUf8sfVBZs6Vw46Wn50w"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"title":"Dune","author":{"name":"Frank Herbert","id":"6b0c600c4da379e1bb7bbd4a"},"year":1965,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-11-29T17:25:32.984Z","updatedAt":"2026-11-29T17:25:32.984Z","id":"6b0c600c4da379e1bb7bbd51"},{"title":"1984","author":{"name":"George Orwell","id":"6b0c600c4da379e1bb7bbd48"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["classic","dystopia"],"createdAt":"2026-11-29T17:25:32.984Z","updatedAt":"2026-11-29T17:25:32.984Z","id":"6b0c600c4da379e1bb7bbd4d"}]
```

### 200 – one book, author populated

```
$ curl -i localhost:3000/api/books/6b0c600c4da379e1bb7bbd4d
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 275
ETag: W/"113-aKNkMecAhfAQ+4Gx9ZQFOm3/eW8"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"1984","author":{"name":"George Orwell","id":"6b0c600c4da379e1bb7bbd48"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["classic","dystopia"],"createdAt":"2026-11-29T17:25:32.984Z","updatedAt":"2026-11-29T17:25:32.984Z","id":"6b0c600c4da379e1bb7bbd4d"}
```

### 200 – stats BEFORE the change

```
$ curl -i localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 127
ETag: W/"7f-IuuXoKk3q4Mmzmn2SMYZ+lTYkCA"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":5,"unread":4,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":3,"history":1,"non-fiction":1,"science":2}}
```

### 201 – create a book (see the Location header)

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Burmese Days","author":"6b0c600c4da379e1bb7bbd48","year":1934,"tags":["  Asia "]}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b0c600dcc02a378b0c426a2
Content-Type: application/json; charset=utf-8
Content-Length: 271
ETag: W/"10f-7IQ0VvygGTIQdcCYx6qLVAwns4E"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Burmese Days","author":{"name":"George Orwell","id":"6b0c600c4da379e1bb7bbd48"},"year":1934,"genre":"other","read":false,"rating":null,"tags":["asia"],"createdAt":"2026-11-29T17:25:33.139Z","updatedAt":"2026-11-29T17:25:33.139Z","id":"6b0c600dcc02a378b0c426a2"}
```

### 200 – stats AFTER the change

```
$ curl -i localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 138
ETag: W/"8a-FKj3jRgWnwf9gjZlrkb0nSaZbFE"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":10,"read":5,"unread":5,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":3,"history":1,"non-fiction":1,"other":1,"science":2}}
```

### 400 – invalid body (see details)

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"","year":3000,"genre":"poetry","tags":["a","b","c","d","e","f"]}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 244
ETag: W/"f4-eyKjbPlGRpmR0+P0W18zoSDqrTs"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Author is required","Title is required","Year must be a whole year and not in the future","Genre must be one of: fiction, non-fiction, science, history, fantasy, other","A book can have at most 5 tags"]}
```

### 400 – rating for a book that is not read

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Keep the Aspidistra Flying","author":"6b0c600c4da379e1bb7bbd48","year":1936,"rating":4}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 90
ETag: W/"5a-ahSJwJYmAyxcSylsNz/JBazdfDg"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["A rating is only allowed when the book is read"]}
```

### 400 – PATCH with only read=false on a rated book (the rating rule still runs)

```
$ curl -i -X PATCH localhost:3000/api/books/6b0c600c4da379e1bb7bbd4d -H 'Content-Type: application/json' -d '{"read":false}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 90
ETag: W/"5a-ahSJwJYmAyxcSylsNz/JBazdfDg"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["A rating is only allowed when the book is read"]}
```

### 400 – malformed id

```
$ curl -i localhost:3000/api/books/abc
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-2rMTynDX4FcbvXZy3WZaUny3pW8"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"\"abc\" is not a valid id"}
```

### 404 – well-formed id that does not exist

```
$ curl -i localhost:3000/api/books/6b0b486546ec8136032a2a1f
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### 400 – author id that does not exist

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Ghost Book","author":"6b0b486546ec8136032a2a1f","year":2000}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 58
ETag: W/"3a-XrDMI5FAvMtm/cjREmk3DeU867o"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Author 6b0b486546ec8136032a2a1f does not exist"}
```

### 409 – duplicate book (same author, title in different case)

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"BURMESE DAYS","author":"6b0c600c4da379e1bb7bbd48","year":1934}'
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 60
ETag: W/"3c-YJy0XpDp5agPe/8cl8QkvyagI8A"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A book with this title and author already exists"}
```

### 409 – delete an author who still has books

```
$ curl -i -X DELETE localhost:3000/api/authors/6b0c600c4da379e1bb7bbd48
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 64
ETag: W/"40-oSwLK+q2g8GsFPHdz5HTFa2MS8o"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete this author: they still have 3 book(s)"}
```

### 204 – delete a book

```
$ curl -i -X DELETE localhost:3000/api/books/6b0c600dcc02a378b0c426a2
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

### 404 – the same delete repeated

```
$ curl -i -X DELETE localhost:3000/api/books/6b0c600dcc02a378b0c426a2
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### 400 – PUT with an incomplete body

```
$ curl -i -X PUT localhost:3000/api/books/6b0c600c4da379e1bb7bbd4d -H 'Content-Type: application/json' -d '{"title":"1984"}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 81
ETag: W/"51-1cVs7t1tUcWdcMGdBKXwYH2fIZk"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Author is required","Year is required"]}
```

### 400 – repeated query parameter

```
$ curl -i 'localhost:3000/api/books?genre=fiction&genre=history'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 60
ETag: W/"3c-DgDM+ZFGdKDXFYaNa5rCUTqkGuw"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Query parameter \"genre\" may only be given once"}
```

### 400 – malformed JSON

```
$ curl -i -X POST localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 42
ETag: W/"2a-Kp6r6EoQdfa9J08PVdn0M1MJ9NY"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Malformed JSON in request body"}
```

### 404 – unknown route under /api

```
$ curl -i localhost:3000/api/nothing
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 21
ETag: W/"15-bm7tJgu8FHlq5QU+Y6gDxOGPfRc"
Date: Sun, 29 Nov 2026 17:25:33 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Not found"}
```

## mongosh evidence

Run inside the container: `docker compose exec mongo mongosh readinglist`.

### `db.books.findOne()`

```
$ docker compose exec -T mongo mongosh readinglist --quiet --eval 'db.books.findOne()'
{
  _id: ObjectId('6b0c600c4da379e1bb7bbd4d'),
  title: '1984',
  author: ObjectId('6b0c600c4da379e1bb7bbd48'),
  year: 1949,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'classic', 'dystopia' ],
  __v: 0,
  createdAt: ISODate('2026-11-29T17:25:32.984Z'),
  updatedAt: ISODate('2026-11-29T17:25:32.984Z')
}
```

In the **book** document the author is stored only as a reference: `author: ObjectId('6b0c600c4da379e1bb7bbd48')`. This is exactly the `_id` of George Orwell in the `authors` collection (next output). The author's name is not copied into the book; the API adds it at read time with `populate('author', 'name')`. The tags are embedded directly in the book as an array of strings. The document also contains `_id`, `__v` and the timestamps as real dates; the shared `toJSON` transform turns `_id` into `id` and removes `__v` before a book is sent to the client.

### `db.authors.findOne()`

```
$ docker compose exec -T mongo mongosh readinglist --quiet --eval 'db.authors.findOne()'
{
  _id: ObjectId('6b0c600c4da379e1bb7bbd48'),
  name: 'George Orwell',
  born: 1903,
  __v: 0,
  createdAt: ISODate('2026-11-29T17:25:32.979Z'),
  updatedAt: ISODate('2026-11-29T17:25:32.979Z')
}
```

The author is a separate document in its own collection with its own `_id`. It knows nothing about its books: the relationship is stored only on the book side, which is why deleting an author needs a check in our code (`countDocuments({ author })`) before it is allowed.

### `db.books.getIndexes()`

```
$ docker compose exec -T mongo mongosh readinglist --quiet --eval 'db.books.getIndexes()'
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { title: 1, author: 1 },
    name: 'title_1_author_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

Next to the default `_id_` index there is my compound index `title_1_author_1` with `unique: true`. Its `collation` has `locale: 'en'` and `strength: 2`, so titles are compared **without case** (`"Burmese Days"` and `"BURMESE DAYS"` are equal). This index is what produced the 409 for the duplicate book above (error code 11000).

## Reasoning questions

**1. Persistence.** When I restarted the server, all books and authors were still there, because they live in MongoDB and not in the server's memory (in Assignment 9 a restart reset the list). After `docker compose down` and `docker compose up -d` I still had 9 books and 5 authors: `down` removes the container, but the data is in the **named volume** `mongo-data`, which survives. After `docker compose down -v` and `up -d` I had 0 books and 0 authors, because `-v` also deletes that volume, so I had to run `npm run seed` again. The lines that explain it are `volumes: - "mongo-data:/data/db"` under the service (MongoDB writes its files to `/data/db`, which is mapped to the volume) and the top-level `volumes: mongo-data:` that declares the named volume.

**2. `unique`.** Creating the same book twice (the second time with the title in capital letters) gave a `MongoServerError` with `code: 11000` ("E11000 duplicate key error ... index: title_1_author_1"); it is **not** a Mongoose `ValidationError`. `unique` is not a validator: it only tells Mongoose to create a unique **index**, and the check is done by MongoDB itself when the document is written. Mongoose validation runs in JavaScript before the write and cannot see the other documents, but the index check is atomic, so even two requests at the same time cannot both succeed. My `translateDbError` helper checks `err.code === 11000` and answers `409`, using `err.keyPattern` to choose the message.

**3. Update validators.** With `findByIdAndUpdate(id, { year: 3000 })` and no options there was **no error** and the year 3000 was really stored, so invalid data got into the database. With `{ runValidators: true }` I got a `ValidationError` ("Year must be a whole year and not in the future") and the year was not changed. Update validators are also limited: they only check the paths in the update and `this` is not the document, so when I set `rating: 4` on "1984" (a book that **is** read) with `runValidators: true`, my rating rule still failed. With find → change → `save()` Mongoose validates the whole document with `this` pointing to it, so rules that depend on two fields (like `read` and `rating`) work correctly.

**4. Not found vs invalid.** A malformed id (for example `abc`) cannot be turned into an ObjectId at all; if it reached `findById`, Mongoose would throw a `CastError`. A well-formed id (24 hex characters) is a valid ObjectId, so the query runs normally and simply finds nothing: Mongoose returns `null` without an error. My API checks every `:id` with `app.param` and `mongoose.isObjectIdOrHexString` and answers **400** for a malformed id; when the query returns `null` the route answers **404**.

**5. Embedding vs referencing.** Tags are small strings that belong to only one book, have no data of their own and are always read together with the book, so embedding them keeps them in the same document and needs no extra query. An author is shared by many books, has its own data (`born`) and its own API, and a name change should happen in one place only, so books keep a reference to it. If tags became real objects with their own data (for example a colour or a description) and we wanted to rename a tag everywhere at once, I would move them to their own collection and reference them.

**6. Integrity and `populate`.** I bypassed my check by deleting Frank Herbert directly with `Author.deleteOne` in a scratch script, then requested "Dune". The book still stores the old author id, but `populate` finds no author with that id and puts `null` there, so the API returned `"author": null` and the client shows "Unknown author". The book now points to something that does not exist, which is why the `409` check in `DELETE /api/authors/:id` is needed. For a list of ten books, `populate` sends only **two** queries (I saw them with `mongoose.set('debug', true)`): one `books.find` for the page and one `authors.find({ _id: { $in: [...] } })` with all the different author ids, not one query per book.

**7. Secrets and configuration.** The connection string is in `server/.env` (my real value, **not committed**, listed in `.gitignore`), in `server/.env.example` (committed, but it only contains the local address without a password) and as a local default in `server.js`. `compose.yaml` and the client contain no connection string. A classmate copies `.env.example` to `.env` and changes `MONGODB_URI` there, and a hosted database (for example Atlas) is used by setting the `MONGODB_URI` environment variable on the server or in the hosting platform. No code has to change.

## Self-study notes

- **Case-insensitive title uniqueness.** I used a compound unique index on `{ title: 1, author: 1 }` with `collation: { locale: 'en', strength: 2 }`. Strength 2 compares letters and accents but ignores upper/lower case. I tested it by creating "Burmese Days" and then "BURMESE DAYS" for the same author: the second request got `409`. `db.books.getIndexes()` shows the collation on the index.
- **Statistics with the aggregation pipeline.** `GET /api/stats` runs two pipelines with `Promise.all`: one `$group` with `_id: null` counts all books, counts the read ones with `$sum` + `$cond` and computes `$avg` of `rating` (`$avg` ignores `null`, so only rated books count, and the result is `null` when none is rated); a second `$group` by `$genre` gives `byGenre`, so genres without books never appear. I chose this instead of loading every book into JavaScript because the database does the counting and only the small result is sent to the server.
- **`isValidObjectId` vs `isObjectIdOrHexString`.** According to the Mongoose docs, `isObjectIdOrHexString` returns true only for ObjectId instances or 24-character hex strings. `isValidObjectId` answers "could Mongoose cast this to an ObjectId", which in older versions was also true for any 12-character string or a number. In my test with Mongoose 9 both functions gave the same results (`"aaaaaaaaaaaa"`, `"abc"` and `123` were all rejected), but I use `isObjectIdOrHexString` because its rule is exactly what my API means by a valid id.
- **Mongoose debug.** `mongoose.set('debug', true)` prints every query Mongoose sends. For `Book.find().limit(10).populate('author', 'name')` it printed `books.find({}, { limit: 10 })` and then a single `authors.find({ _id: { $in: [ ...5 ids ] } }, { projection: { name: 1 } })`.
- **`lean()`.** A `lean()` query returns plain JavaScript objects instead of Mongoose documents. They are faster, but they have no `toJSON` transform, so the JSON contained `_id` and `__v` instead of `id`. That is why my routes do not use `lean()` for data sent to the client.
- **`docker compose logs`.** `docker compose logs mongo --tail 20` shows MongoDB's own log lines (JSON with `"s"` = severity, for example `I` info, `W` warning, `F` fatal). This is how I found why MongoDB did not start (see Challenges).

## Challenges

- **MongoDB 8 would not start.** With `mongo:8` the server always failed with `ECONNREFUSED`. `docker compose logs mongo` showed a fatal message: Linux kernel versions 6.19 to 7.0.13 have a known incompatibility with this MongoDB version (SERVER-121912), and Docker Desktop's Linux VM uses such a kernel. I pinned the image to `mongo:8.0.4`, which is still major version 8 and starts normally, and recreated the volume with `docker compose down -v`.
- **A typo in `npm install`.** I typed `npm install mongose`, which installed an empty security placeholder package instead of Mongoose. I noticed it in `package.json`, uninstalled it and installed `mongoose`.
- **The client ran on port 5174.** An old Vite process still used port 5173, so the new client started on 5174 and CORS blocked it (the server only accepts `http://localhost:5173`). I stopped the old process and restarted the client on 5173 instead of changing the CORS origin.
- **The rating rule on `PATCH`.** On `save()` Mongoose only runs the validators of the paths that changed, so sending only `{ "read": false }` for a rated book did not check the rating. I added a `pre('validate')` hook that marks `rating` as modified whenever `read` changes.
- **Small mistakes with names and paths.** I saved the client API module as `author.js` instead of `authors.js` (Vite could not resolve the import), wrote `ret.toString()` instead of `ret._id.toString()` in the `toJSON` transform, and often ran `node` or `npm` commands from the wrong folder. Reading the error messages carefully (they always showed the path or the name) helped me fix them quickly.

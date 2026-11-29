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

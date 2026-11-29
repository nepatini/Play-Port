# PlayPort

PlayPort is an Electron desktop application for managing games from several
PC platforms, with a separate Express API for authenticated, client-scoped
library data.

## Technology

- Electron 45, React 19, and TypeScript 7
- Node.js and Express 5
- SQLite through `better-sqlite3`
- JWT authentication and bcrypt password hashes

## Desktop application

Install dependencies and start the desktop app:

```bash
npm ci
npm start
```

`npm start` builds the renderer before starting Electron. For renderer
hot-reload, run `npm run dev` in one terminal and `npm start -- --dev` in another.
The desktop app opens the bundled renderer by default.

Start the API before signing in. The signed-in account determines which
library the desktop app loads. The app supports manual entry, Quick Scan,
Full Scan, scan cancellation, game import, platform-aware launching, and search.

## API server

The API is a separate process from the Electron desktop app. Copy
`.env.example` to `.env`, replace the example token secret and passwords, then
start the server:

```bash
npm run server
```

Set `SEED_DEMO=true` to create missing demo accounts: `admin1` (owner) and
`user1` (member) belong to Client 1, while `admin2` (owner) and `user2`
(member) belong to Client 2. Configure
`ADMIN1_PASSWORD`, `USER1_PASSWORD`, `ADMIN2_PASSWORD`, and `USER2_PASSWORD`
in `.env`. Passwords for existing accounts are never replaced during seeding;
those password variables are required only for accounts that do not yet exist.
Existing demo roles are corrected without changing their passwords. Accounts
assigned to another client are left untouched and cause seeding to stop with an
error. Use a `TOKEN_SECRET` of at least 32 characters.

The API exposes:

- `POST /api/login`
- `GET /api/health`
- `GET`, `POST`, and `DELETE /api/games`
- `GET` and `PUT /api/settings`

Both owners and members can view, scan, import, add, delete, and launch games
in their own client library. Only owners can change client settings; members
can view them. JWT claims determine the client scope, so a user cannot access
another client's library. Existing databases are migrated transactionally to
the `owner` and `member` roles without losing users or passwords. The demo
account usernames `admin1` and `admin2` are retained for compatibility, but
they have the `owner` role; the application has no administrator role or panel.

Docker Compose runs the API service and stores its SQLite database in a
persistent volume:

```bash
docker compose up --build
```

Configure the desktop API origin with `PLAYPORT_API_URL` in the environment or
the local `.env` file. It defaults to `http://localhost:3000`. Remote API
connections require HTTPS.

Electron sends requests from its main process through a restricted preload
bridge. The server needs no browser CORS exception for the desktop app.
The desktop session and its JWT are held in memory and cleared on logout
or when an authenticated API request returns HTTP 401.

## Validation

```bash
npm test
npm run build
npm run lint
```

The tests cover Electron scanning, duplicate handling, launcher selection,
database migrations, API authentication and roles, tenant isolation, settings,
library limits, and demo account seeding.

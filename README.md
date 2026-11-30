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
Quick Scan checks installed platforms, their known library locations, and
Windows registry entries. Full Scan performs those checks and additionally
searches local drives for validated platform libraries in custom folders.

## API server

The API is a separate process from the Electron desktop app. Copy
`.env.example` to `.env`, set a random `TOKEN_SECRET` of at least 32 characters,
and set `ADMIN_PASSWORD`, `USER1_PASSWORD`, `USER2_PASSWORD`, and
`USER3_PASSWORD`. Set `SEED_DEMO=true` to create missing test accounts, then
start the server:

```bash
npm run server
```

Seeding creates `admin` (admin) and `user1` (member) for Client 1, `user2`
(member) for Client 2, and `user3` (member) for Client 3. Passwords for existing
accounts are never replaced, and password variables are required only for
accounts that do not yet exist. Existing owners are migrated to members without
changing their client, password, games, or client settings. Any other admin
accounts are demoted when the single `admin` test account is seeded.

The API exposes:

- `POST /api/login`
- `GET /api/health`
- `GET`, `POST`, and `DELETE /api/games`
- `GET /api/settings`
- `GET /api/admin/clients`
- `PUT /api/admin/clients/:id/settings`

Admins and members can view, scan, import, add, delete, and launch games only
in their own client library. Members can view their account's client settings
but cannot change them. The admin Settings page lists client game counts and
allows changing each client's limit independently. Admin settings permissions
do not grant access to other clients' game libraries. Unauthenticated requests
receive HTTP 401 and non-admin requests to admin endpoints receive HTTP 403.
JWT authentication remains stateless. Existing databases are migrated
transactionally from `owner`/`member` roles to `admin`/`member`: old owners
become members and retain their client associations, while games and client
limits are preserved.

Docker Compose runs the API service and stores its SQLite database in a
persistent `playport_data` volume. For the first startup, configure the
password variables and `SEED_DEMO=true` in `.env`, then run:

```bash
docker compose up --build -d
```

For an existing deployment, update `.env` with the new test account password
variables and set `SEED_DEMO=true`, then rebuild and recreate only the service
with `docker compose up --build -d`. The named volume is reused and its database
is migrated on startup. Do not use `docker compose down -v`; it deletes the
database volume. Seeding is disabled by default (`SEED_DEMO=false` in Compose),
so enable it for this upgrade to create the single admin account and the
requested test accounts.

Configure the desktop API origin with `PLAYPORT_API_URL` in the environment or
the local `.env` file. It defaults to `http://localhost:3000`. Remote API
connections require HTTPS.

Electron sends requests from its main process through a restricted preload
bridge. The server needs no browser CORS exception for the desktop app.
The desktop session and its JWT are held in memory and cleared on logout
or when an authenticated API request returns HTTP 401.

## Performance benchmarks

Run the API and Electron/React measurements on Windows with:

```bash
npm run benchmark:api
npm run benchmark:ui
npm run benchmark
```

Each run creates a temporary SQLite database, three isolated benchmark
clients, and synthetic game records for 100, 300, and 500 games. The API test
uses five warm-up requests and 20 measured requests per size. The UI test
builds the renderer, starts the real Electron app and temporary REST API,
then uses five warm-up loads and 10 measured loads per size through Electron
IPC and the real `GameList`. It records the first UI library load separately.
Login, game scanning, application startup, and fixture creation are outside
the UI timing boundary. The Electron window, API server, and temporary files
are closed and removed when the benchmark finishes. No real game installation,
`server/playport.db`, or Docker volume is used. Node.js 22 or later is required
for the built-in WebSocket client used to automate Electron DevTools.

## Validation

```bash
npm test
npm run build
npm run lint
```

The tests cover Electron scanning, duplicate handling, launcher selection,
database migrations, API authentication and roles, tenant isolation, settings,
library limits, and demo account seeding.

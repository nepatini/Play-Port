# PlayPort architecture

## System overview

```mermaid
flowchart TD
    U[Desktop user] --> R[React renderer]
    R -->|Restricted API| P[preload.cjs]
    P -->|IPC| I[Electron IPC handlers]
    I --> D[SQLite database]
    I --> S[Quick and Full Scan]
    I --> L[Game launcher]

    A[API client] -->|HTTP /api| X[Express app]
    X --> M[Authentication middleware]
    X --> D
    D --> B[(better-sqlite3)]
```

The desktop application and REST API are separate entry points. The desktop
renderer currently calls Electron through `preload.cjs`; it is not connected
to the REST API as a browser client.

## Electron desktop application

| Module | Responsibility |
|---|---|
| `electron/main.cjs` | Starts Electron and coordinates window and IPC setup |
| `electron/window.cjs` | Creates the secured `BrowserWindow` |
| `electron/ipc.cjs` | Registers the restricted renderer operations and scan cancellation |
| `electron/preload.cjs` | Exposes the small `electronAPI` bridge |
| `electron/scanner.cjs` | Runs Quick Scan or Full Scan and combines platform results |
| `electron/scanners/*.cjs` | Reads platform-specific manifests, registry entries, and install locations |
| `electron/scanners/folderScanner.cjs` | Finds validated platform/game-library folders for Full Scan |
| `electron/registryReader.cjs` | Reads Windows registry data |
| `electron/registry.cjs` | Filters registry programs and accepts likely game installations |
| `electron/scanners/gameDetector.cjs` | Evaluates metadata, engine files, and game-folder evidence |
| `electron/drives.cjs` | Finds available local Windows drives |
| `electron/launcher.cjs` | Chooses and runs a safe platform-aware launch action |
| `electron/database.cjs` | Opens SQLite and exposes the database API |
| `electron/database/schema.cjs` | Creates tables and applies additive migrations |
| `electron/database/games.cjs` | Validates, adds, lists, and deletes tenant-scoped games |
| `electron/gameUtils.cjs` | Normalizes paths, checks duplicate identity, and validates local paths |

Quick Scan uses known platform installation information and the Windows
registry. Full Scan additionally searches local drives for validated platform
libraries, then passes each library to its platform scanner. It does not import
arbitrary executable files.

## API server

`server/server.cjs` loads environment configuration, opens the database,
optionally seeds demo users, and starts the listener. `server/app.cjs` mounts
the route modules. Authentication and administrator checks live in separate
middleware.

| Module | Responsibility |
|---|---|
| `server/routes/auth.cjs` | Validates credentials and returns a signed JWT |
| `server/routes/games.cjs` | Lists, adds, and administrator-deletes games |
| `server/routes/settings.cjs` | Reads and updates the authenticated client's game limit |
| `server/middleware/authenticate.cjs` | Verifies bearer JWTs |
| `server/middleware/requireAdmin.cjs` | Restricts administrator operations |
| `server/auth.cjs` | Hashes and checks passwords; creates and verifies tokens |
| `server/seed.cjs` | Creates demo clients/accounts from password environment variables |

The API paths are:

| Method | Path | Access |
|---|---|---|
| `GET` | `/api/health` | Public |
| `POST` | `/api/login` | Public |
| `GET` | `/api/games` | Authenticated |
| `POST` | `/api/games` | Authenticated |
| `DELETE` | `/api/games/:id` | Admin |
| `GET` | `/api/settings` | Authenticated |
| `PUT` | `/api/settings` | Admin |
| `GET` | `/api/admin` | Admin |

All tenant-scoped reads and writes take `clientId` from the verified token.
Request bodies cannot select a different client. JWT authorization is
stateless: the server does not keep an in-memory session.

## Database

SQLite contains `clients`, `users`, and `games`. `clients.maxGames` stores each
client's library limit. Games retain `platform`, `appId`, `launchTarget`, and
`launchType`. Existing game records are preserved when the metadata columns
are added; an older clients table is also migrated to include `maxGames`.
Database statements use parameters, and game operations scope by `clientId`.

The API creates the database with local-path checking disabled because the
server cannot inspect the desktop user's Windows filesystem. Electron validates
local executable paths before importing or launching them.

## Tests and commands

```bash
npm test
npm run build
npm run lint
npm run server
```

`npm test` runs the Electron scanner/database/launcher tests and the server API
and seed tests. `npm run build` checks TypeScript and creates the Vite
production bundle. Docker Compose runs the API service; it does not currently
serve the Electron renderer as a web application.

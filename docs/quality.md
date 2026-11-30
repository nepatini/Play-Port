# Performance quality attribute

The quality attribute selected in Phase I remains **Performance**. Its success
criterion is unchanged: a 500-game library must be completely loaded in less
than **1000 ms**.

## Reproducible benchmark setup

Run `npm run benchmark:api` for authenticated API measurements,
`npm run benchmark:ui` for Electron/React measurements, or `npm run benchmark`
for both. Each script creates a temporary SQLite database, three isolated
clients, and synthetic 100-, 300-, and 500-game libraries. Records have unique
names, platform values, app identifiers, and executable paths; no games need
to be installed. The fixture, API server, Electron process, and temporary
profile are cleaned up after each run. The scripts do not open
`server/playport.db` or use the Docker volume.

The recorded run used:

- Date: 2026-11-30
- OS: Windows 11 Pro 10.0.26300, 64-bit
- CPU: Intel(R) Core(TM) i3-10100 CPU @ 3.60GHz
- RAM: 15.87 GiB available to Node.js
- Node.js: v24.14.0
- Electron: 45.2.3
- Environment: local temporary SQLite and loopback HTTP API; production
  Electron renderer; no installed-game scan

## Measurement boundaries

**API:** the timer starts immediately before the authenticated
`GET /api/games` fetch and stops after the complete response body has been
received and parsed as JSON. Login, server startup, and fixture generation are
excluded. Every response is checked for its exact expected number of games.
Each library size has five warm-up requests and 20 measured requests.

**Electron/React UI:** the real Electron app calls the existing `loadGames()`
path. Its timer starts with `performance.now()` immediately before that call
in the `Library` component. It includes the Electron IPC request, REST request,
response delivery, React update, and `GameList` rows being present in the DOM.
The UI benchmark waits two `requestAnimationFrame` callbacks after the React
commit, then verifies the exact row count. The harness also verifies that the
filter is `All Games` and search is empty. Each size has five warm-up and 10
measured loads. The first 100-game load is recorded separately.

UI login, game scanning, application startup, build time, database setup, and
the automation harness polling are outside the measured interval. No synthetic
progress is used. The P95 is the nearest-rank percentile; with 10 UI samples,
P95 equals the maximum sample.

## Results

The latest `npm run benchmark` results are recorded in
[benchmark-results.txt](benchmark-results.txt). All values are milliseconds.

| API games | Samples | Min | Mean | Median | Max | P95 |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 20 | 2.93 | 3.49 | 3.26 | 5.48 | 4.71 |
| 300 | 20 | 3.54 | 4.25 | 4.23 | 5.08 | 4.93 |
| 500 | 20 | 4.33 | 4.80 | 4.68 | 6.80 | 5.84 |

| UI games | Samples | Min | Mean | Median | Max | P95 | < 1000 ms |
|---:|---:|---:|---:|---:|---:|---:|:---:|
| First load, 100 | 1 | — | — | — | 66.10 | — | — |
| 100 | 10 | 13.20 | 14.19 | 14.15 | 15.90 | 15.90 | Pass |
| 300 | 10 | 26.00 | 28.49 | 27.80 | 31.70 | 31.70 | Pass |
| 500 | 10 | 41.00 | 49.55 | 46.60 | 60.80 | 60.80 | Pass |

The measured 500-game UI load completed in at most **60.80 ms**, below the
1000 ms Phase I criterion. This is the observed result for this machine and
test fixture, not a guarantee for every device or production environment.

## Database query plan and design decision

`electron/database/schema.cjs` creates the `games_client` index on
`games(clientId)`. `GET /api/games` queries
`SELECT * FROM games WHERE clientId = ?`, so SQLite can seek to the requested
client's index entries instead of scanning game rows belonging to every
client. It then reads the matching game rows; the index does not change tenant
filtering or the API response.

The benchmark runs `EXPLAIN QUERY PLAN` against that exact query. The observed
plan was:

```text
SEARCH games USING INDEX games_client (clientId=?)
```

The index is used as intended. No additional optimization was justified by
these measurements, and no library behavior or client isolation was changed
for benchmark results.

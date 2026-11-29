# Performance notes

The project has a historical API benchmark record in
[benchmark-results.txt](benchmark-results.txt). It reports a short local
HTTP/SQLite run from Node 22 on Linux. The benchmark script and an
`npm run benchmark` package command are not present in the current repository,
so those numbers are historical and cannot be reproduced from this checkout.
They are not a performance result for the current refactored application.

The existing automated tests check database queries, tenant separation,
platform scanning, and API behavior. They do not measure end-to-end React
render time or establish a sub-second performance guarantee.

For a future reproducible performance check, add a small benchmark using a
temporary database with 100, 300, and 500 games, issue authenticated
`GET /api/games` requests, and separately measure renderer list rendering.
Record the Node version, operating system, CPU, measured sample count, and
whether each result is API-only or end-to-end.

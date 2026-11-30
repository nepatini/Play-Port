const SQLite = require('better-sqlite3')
const {
    createBenchmarkFixture,
    printEnvironment,
    printStatistics,
    startApiServer
} = require('./benchmark-fixture.cjs')

async function login(baseUrl, user) {
    const response = await fetch(`${baseUrl}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            username: user.username,
            password: user.password
        })
    })

    if (!response.ok) {
        throw new Error(`Benchmark login failed: HTTP ${response.status}`)
    }

    const session = await response.json()
    if (session.role !== 'member' || !session.token) {
        throw new Error('Benchmark login returned an invalid session')
    }

    return session.token
}

async function fetchLibrary(baseUrl, token, expectedCount) {
    const response = await fetch(`${baseUrl}/api/games`, {
        headers: { Authorization: `Bearer ${token}` }
    })

    if (!response.ok) {
        throw new Error(`GET /api/games failed: HTTP ${response.status}`)
    }

    const games = await response.json()
    if (!Array.isArray(games) || games.length !== expectedCount) {
        throw new Error(
            `Expected ${expectedCount} games, received ${games?.length ?? 'invalid data'}`
        )
    }

    return games.length
}

async function runBenchmark() {
    let fixture
    let api

    try {
        fixture = createBenchmarkFixture()
        api = await startApiServer(fixture.db)
        const queryDb = new SQLite(fixture.databasePath, { readonly: true })
        let queryPlan
        try {
            queryPlan = queryDb.prepare(
                'EXPLAIN QUERY PLAN SELECT * FROM games WHERE clientId = ?'
            ).all(fixture.users[0].clientId)
        } finally {
            queryDb.close()
        }
        const planDetails = queryPlan.map(step => step.detail)
        if (!planDetails.some(detail => detail.includes('games_client'))) {
            throw new Error(
                `Client library query does not use games_client: ${planDetails.join('; ')}`
            )
        }

        printEnvironment('API benchmark')
        console.log(`SQLite query plan: ${planDetails.join('; ')}`)
        console.log(
            'Boundary: authenticated GET request start through complete response ' +
            'body and JSON parsing; login, fixture creation, and server startup excluded.'
        )
        console.log('Warm-up: 5 per size; measured requests: 20 per size.')

        for (const user of fixture.users) {
            const token = await login(api.baseUrl, user)

            for (let warmup = 0; warmup < 5; warmup += 1) {
                await fetchLibrary(api.baseUrl, token, user.count)
            }

            const samples = []
            for (let sample = 0; sample < 20; sample += 1) {
                const startedAt = performance.now()
                await fetchLibrary(api.baseUrl, token, user.count)
                samples.push(performance.now() - startedAt)
            }

            printStatistics(`${user.count} games (${samples.length} measured)`, samples)
        }
    } finally {
        try {
            if (api) {
                await api.close()
            }
        } finally {
            if (fixture) {
                fixture.cleanup()
            }
        }
    }
}

runBenchmark().catch(error => {
    console.error('API benchmark failed:', error)
    process.exitCode = 1
})

const fs = require('fs')
const os = require('os')
const path = require('path')
const { randomBytes } = require('crypto')
const { createDatabase } = require('../electron/database.cjs')
const { createApp } = require('../server/app.cjs')
const { hashPassword } = require('../server/auth.cjs')

const gameCounts = [100, 300, 500]
const benchmarkPassword = 'playport-benchmark-only'

function createBenchmarkFixture() {
    const directory = fs.mkdtempSync(
        path.join(os.tmpdir(), 'playport-benchmark-')
    )
    const databasePath = path.join(directory, 'benchmark.db')
    const originalTokenSecret = process.env.TOKEN_SECRET
    process.env.TOKEN_SECRET = randomBytes(32).toString('hex')

    let db

    try {
        db = createDatabase(databasePath, { validateLocalPath: false })
        const users = gameCounts.map((count, index) => {
            const clientId = 9801 + index
            const username = `benchmark${count}`
            db.seedClient(clientId, `Benchmark ${count}`)
            db.updateLimit(clientId, 1000)
            db.seedUser(
                username,
                hashPassword(benchmarkPassword),
                'member',
                clientId
            )

            for (let gameIndex = 0; gameIndex < count; gameIndex += 1) {
                const identifier = `${clientId}-${gameIndex + 1}`
                const gamePath =
                    `C:\\PlayPortBenchmark\\Client${clientId}\\Game${gameIndex + 1}\\game.exe`
                const platform = gameIndex % 2 === 0 ? 'Steam' : 'GOG'
                const result = db.addGame(
                    `Benchmark Game ${identifier}`,
                    gamePath,
                    clientId,
                    {
                        platform,
                        appId: `benchmark-${identifier}`,
                        launchTarget: gamePath,
                        launchType: 'executable'
                    }
                )

                if (result !== 'success') {
                    throw new Error(
                        `Could not create benchmark game ${identifier}: ${result}`
                    )
                }
            }

            return { count, clientId, username, password: benchmarkPassword }
        })

        return {
            directory,
            databasePath,
            db,
            users,
            cleanup() {
                try {
                    db.close()
                } finally {
                    try {
                        fs.rmSync(directory, { recursive: true, force: true })
                    } finally {
                        restoreTokenSecret(originalTokenSecret)
                    }
                }
            }
        }
    } catch (error) {
        db?.close()
        fs.rmSync(directory, { recursive: true, force: true })
        restoreTokenSecret(originalTokenSecret)
        throw error
    }
}

function restoreTokenSecret(originalTokenSecret) {
    if (originalTokenSecret === undefined) {
        delete process.env.TOKEN_SECRET
    } else {
        process.env.TOKEN_SECRET = originalTokenSecret
    }
}

async function startApiServer(db) {
    const server = createApp(db).listen(0, '127.0.0.1')
    await new Promise((resolve, reject) => {
        server.once('listening', resolve)
        server.once('error', reject)
    })

    return {
        server,
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        close() {
            return new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve())
            })
        }
    }
}

function getEnvironmentDetails() {
    return {
        os: `${os.type()} ${os.release()} ${os.arch()}`,
        cpu: os.cpus()[0]?.model || 'Unknown',
        ramGiB: (os.totalmem() / (1024 ** 3)).toFixed(2),
        node: process.version,
        electron: require('electron/package.json').version
    }
}

function summarize(samples) {
    if (samples.length === 0) {
        throw new Error('Cannot summarize an empty sample set')
    }

    const sorted = [...samples].sort((first, second) => first - second)
    const middle = Math.floor(sorted.length / 2)

    return {
        min: sorted[0],
        mean: samples.reduce((total, sample) => total + sample, 0) / samples.length,
        median: sorted.length % 2 === 0
            ? (sorted[middle - 1] + sorted[middle]) / 2
            : sorted[middle],
        max: sorted[sorted.length - 1],
        p95: sorted[Math.ceil(sorted.length * 0.95) - 1]
    }
}

function printEnvironment(label) {
    const environment = getEnvironmentDetails()
    console.log(`${label}: ${new Date().toISOString()}`)
    console.log(`OS ${environment.os}; CPU ${environment.cpu}`)
    console.log(
        `RAM ${environment.ramGiB} GiB; Node ${environment.node}; ` +
        `Electron ${environment.electron}`
    )
}

function printStatistics(label, samples) {
    const results = summarize(samples)
    console.log(
        `${label}: min ${results.min.toFixed(2)} ms; ` +
        `mean ${results.mean.toFixed(2)} ms; ` +
        `median ${results.median.toFixed(2)} ms; ` +
        `max ${results.max.toFixed(2)} ms; ` +
        `P95 ${results.p95.toFixed(2)} ms`
    )
    return results
}

module.exports = {
    benchmarkPassword,
    createBenchmarkFixture,
    gameCounts,
    getEnvironmentDetails,
    printEnvironment,
    printStatistics,
    startApiServer
}

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

test('Server starts from environment configuration and creates its database folder', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-start-test-'))
    const previousEnvironment = {
        TOKEN_SECRET: process.env.TOKEN_SECRET,
        DB_PATH: process.env.DB_PATH,
        PORT: process.env.PORT,
        SEED_DEMO: process.env.SEED_DEMO
    }
    const databasePath = path.join(folder, 'nested', 'playport.db')
    let server

    process.env.TOKEN_SECRET = 'playport-start-test-secret-over-32-characters'
    process.env.DB_PATH = databasePath
    process.env.PORT = '0'
    process.env.SEED_DEMO = 'false'

    try {
        const { startServer } = require('../server.cjs')
        server = startServer()
        await new Promise(resolve => server.once('listening', resolve))

        const address = server.address()
        const response = await fetch(
            `http://127.0.0.1:${address.port}/api/health`
        )

        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), { status: 'OK' })
        assert.equal(fs.existsSync(databasePath), true)
    } finally {
        if (server && server.listening) {
            await new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve())
            })
        }

        for (const [key, value] of Object.entries(previousEnvironment)) {
            if (value === undefined) {
                delete process.env[key]
            } else {
                process.env[key] = value
            }
        }

        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Server rejects short JWT secrets before creating the database', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-secret-test-'))
    const previousEnvironment = {
        TOKEN_SECRET: process.env.TOKEN_SECRET,
        DB_PATH: process.env.DB_PATH
    }
    const databasePath = path.join(folder, 'nested', 'playport.db')

    process.env.TOKEN_SECRET = 'too-short'
    process.env.DB_PATH = databasePath

    try {
        const { startServer } = require('../server.cjs')
        assert.throws(
            () => startServer(),
            /TOKEN_SECRET must contain at least 32 characters/
        )
        assert.equal(fs.existsSync(databasePath), false)
    } finally {
        for (const [key, value] of Object.entries(previousEnvironment)) {
            if (value === undefined) {
                delete process.env[key]
            } else {
                process.env[key] = value
            }
        }

        fs.rmSync(folder, { recursive: true, force: true })
    }
})

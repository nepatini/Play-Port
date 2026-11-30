const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { createDatabase } = require('../../electron/database.cjs')
const { createApp } = require('../app.cjs')
const { hashPassword, verifyToken } = require('../auth.cjs')
const jwt = require('jsonwebtoken')

process.env.TOKEN_SECRET = 'playport-test-only-secret-at-least-32'

async function withServer(run) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-api-test-'))
    const db = createDatabase(
        path.join(folder, 'test.db'),
        { validateLocalPath: false }
    )

    db.seedClient(1, 'Client 1')
    db.seedClient(2, 'Client 2')
    db.seedClient(3, 'Client 3')
    db.seedUser('admin', hashPassword('Admin-test'), 'admin', 1)
    db.seedUser('user1', hashPassword('UserOne-test'), 'member', 1)
    db.seedUser('user2', hashPassword('UserTwo-test'), 'member', 2)
    db.seedUser('user3', hashPassword('UserThree-test'), 'member', 3)

    const server = createApp(db).listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    const address = server.address()
    const baseUrl = `http://127.0.0.1:${address.port}`

    try {
        await run(baseUrl, db)
    } finally {
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve())
        })
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
}

async function login(baseUrl, username, password) {
    const response = await fetch(`${baseUrl}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    })

    return {
        response,
        body: await response.json()
    }
}

function authHeaders(token) {
    return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
    }
}

async function listen(db) {
    const server = createApp(db).listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    const address = server.address()

    return {
        server,
        baseUrl: `http://127.0.0.1:${address.port}`
    }
}

test('Admin and member login issue role-scoped tokens and reject invalid credentials', async () => {
    await withServer(async baseUrl => {
        const member = await login(baseUrl, 'user1', 'UserOne-test')
        assert.equal(member.response.status, 200)
        assert.equal(member.body.clientId, 1)
        assert.equal(member.body.role, 'member')
        assert.equal(verifyToken(member.body.token).role, 'member')

        const admin = await login(baseUrl, 'admin', 'Admin-test')
        assert.equal(admin.response.status, 200)
        assert.equal(admin.body.role, 'admin')
        assert.equal(verifyToken(admin.body.token).role, 'admin')

        const expiredToken = jwt.sign({
            userId: verifyToken(member.body.token).userId,
            clientId: member.body.clientId,
            role: member.body.role
        }, process.env.TOKEN_SECRET, { expiresIn: -1 })
        const expired = await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(expiredToken)
        })
        assert.equal(expired.status, 401)

        const invalidLogin = await login(baseUrl, 'user1', 'wrong-password')
        assert.equal(invalidLogin.response.status, 401)
        assert.equal((await fetch(`${baseUrl}/api/admin/clients`)).status, 401)
        assert.equal((await fetch(`${baseUrl}/api/games`)).status, 401)

        const denied = await fetch(`${baseUrl}/api/admin/clients`, {
            headers: authHeaders(member.body.token)
        })
        assert.equal(denied.status, 403)

        const deniedUpdate = await fetch(
            `${baseUrl}/api/admin/clients/1/settings`,
            {
                method: 'PUT',
                headers: authHeaders(member.body.token),
                body: JSON.stringify({ maxGames: 2 })
            }
        )
        assert.equal(deniedUpdate.status, 403)
    })
})

test('Admins can list clients and change each client limit independently', async () => {
    await withServer(async baseUrl => {
        const admin = (await login(baseUrl, 'admin', 'Admin-test')).body.token
        const headers = authHeaders(admin)

        const clientsResponse = await fetch(`${baseUrl}/api/admin/clients`, {
            headers
        })
        assert.equal(clientsResponse.status, 200)
        assert.deepEqual(await clientsResponse.json(), [
            { id: 1, name: 'Client 1', maxGames: 1000, currentGames: 0 },
            { id: 2, name: 'Client 2', maxGames: 1000, currentGames: 0 },
            { id: 3, name: 'Client 3', maxGames: 1000, currentGames: 0 }
        ])

        const firstUpdate = await fetch(
            `${baseUrl}/api/admin/clients/1/settings`,
            {
                method: 'PUT',
                headers,
                body: JSON.stringify({ maxGames: 4, clientId: 2 })
            }
        )
        assert.equal(firstUpdate.status, 200)
        assert.deepEqual(await firstUpdate.json(), {
            id: 1, name: 'Client 1', maxGames: 4, currentGames: 0
        })

        const secondUpdate = await fetch(
            `${baseUrl}/api/admin/clients/2/settings`,
            {
                method: 'PUT',
                headers,
                body: JSON.stringify({ maxGames: 8 })
            }
        )
        assert.equal(secondUpdate.status, 200)

        const clients = await (await fetch(`${baseUrl}/api/admin/clients`, {
            headers
        })).json()
        assert.deepEqual(clients.map(client => client.maxGames), [4, 8, 1000])

        const invalidLimit = await fetch(
            `${baseUrl}/api/admin/clients/1/settings`,
            {
                method: 'PUT',
                headers,
                body: JSON.stringify({ maxGames: 0 })
            }
        )
        assert.equal(invalidLimit.status, 400)
        assert.equal((await fetch(`${baseUrl}/api/admin/clients/invalid/settings`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ maxGames: 5 })
        })).status, 400)
    })
})

test('Members can read only their own settings and cannot change settings', async () => {
    await withServer(async baseUrl => {
        const user1 = (await login(baseUrl, 'user1', 'UserOne-test')).body.token
        const user2 = (await login(baseUrl, 'user2', 'UserTwo-test')).body.token

        const settings = await fetch(`${baseUrl}/api/settings`, {
            headers: authHeaders(user1)
        })
        assert.deepEqual(await settings.json(), {
            username: 'user1',
            clientId: 1,
            clientName: 'Client 1',
            currentGames: 0,
            maxGames: 1000
        })

        const denied = await fetch(`${baseUrl}/api/settings`, {
            method: 'PUT',
            headers: authHeaders(user1),
            body: JSON.stringify({ maxGames: 7 })
        })
        assert.equal(denied.status, 403)

        const admin = (await login(baseUrl, 'admin', 'Admin-test')).body.token
        const updated = await fetch(`${baseUrl}/api/admin/clients/1/settings`, {
            method: 'PUT',
            headers: authHeaders(admin),
            body: JSON.stringify({ maxGames: 2 })
        })
        assert.equal(updated.status, 200)

        const unchanged = await fetch(`${baseUrl}/api/settings`, {
            headers: authHeaders(user2)
        })
        assert.equal((await unchanged.json()).maxGames, 1000)
    })
})

test('Game libraries remain isolated and imports honor each client limit', async () => {
    await withServer(async baseUrl => {
        const admin = (await login(baseUrl, 'admin', 'Admin-test')).body.token
        const user1 = (await login(baseUrl, 'user1', 'UserOne-test')).body.token
        const user2 = (await login(baseUrl, 'user2', 'UserTwo-test')).body.token

        await fetch(`${baseUrl}/api/admin/clients/1/settings`, {
            method: 'PUT',
            headers: authHeaders(admin),
            body: JSON.stringify({ maxGames: 1 })
        })

        const added = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(user1),
            body: JSON.stringify({
                name: 'Client One Game',
                gamePath: 'D:\\Remote Games\\Game.exe',
                clientId: 2
            })
        })
        assert.equal(added.status, 201)
        const gameId = (await (await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(user1)
        })).json())[0].id

        const importAtLimit = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(user1),
            body: JSON.stringify({
                name: 'Second Game',
                gamePath: 'D:\\Remote Games\\Second.exe'
            })
        })
        assert.equal(importAtLimit.status, 409)

        const otherClientImport = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(user2),
            body: JSON.stringify({
                name: 'Client Two Game',
                gamePath: 'D:\\Remote Games\\Game.exe'
            })
        })
        assert.equal(otherClientImport.status, 201)

        const clientTwoGames = await (await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(user2)
        })).json()
        assert.equal(clientTwoGames.length, 1)

        const hiddenGame = await fetch(`${baseUrl}/api/games/${gameId}`, {
            headers: authHeaders(user2)
        })
        assert.equal(hiddenGame.status, 404)

        const adminLibrary = await (await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(admin)
        })).json()
        assert.equal(adminLibrary.length, 1)
        assert.equal(adminLibrary[0].clientId, 1)

        const deleted = await fetch(`${baseUrl}/api/games/${gameId}`, {
            method: 'DELETE',
            headers: authHeaders(user2)
        })
        assert.equal(deleted.status, 404)
    })
})

test('API remains stateless and keeps health public', async () => {
    await withServer(async baseUrl => {
        const health = await fetch(`${baseUrl}/api/health`)
        assert.equal(health.status, 200)
        assert.deepEqual(await health.json(), { status: 'OK' })

        const { body } = await login(baseUrl, 'user1', 'UserOne-test')
        const games = await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(body.token)
        })

        assert.equal(games.status, 200)
        assert.equal(games.headers.get('set-cookie'), null)
    })
})

test('A valid JWT remains usable after the API server restarts', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-restart-test-'))
    const db = createDatabase(
        path.join(folder, 'test.db'),
        { validateLocalPath: false }
    )
    db.seedClient(1, 'Client 1')
    db.seedUser('user1', hashPassword('UserOne-test'), 'member', 1)

    let server

    try {
        const firstServer = await listen(db)
        server = firstServer.server
        const token = (await login(
            firstServer.baseUrl,
            'user1',
            'UserOne-test'
        )).body.token

        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve())
        })

        const restartedServer = await listen(db)
        server = restartedServer.server
        const response = await fetch(`${restartedServer.baseUrl}/api/games`, {
            headers: authHeaders(token)
        })

        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), [])
    } finally {
        if (server && server.listening) {
            await new Promise((resolve, reject) => {
                server.close(error => error ? reject(error) : resolve())
            })
        }

        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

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

    db.seedClient(1, 'Client One')
    db.seedClient(2, 'Client Two')
    db.seedClient(3, 'Client Three')
    db.seedUser('user1', hashPassword('UserOne-test'), 'member', 1)
    db.seedUser('user2', hashPassword('UserTwo-test'), 'member', 2)
    db.seedUser('admin1', hashPassword('AdminOne-test'), 'owner', 1)
    db.seedUser('admin2', hashPassword('AdminTwo-test'), 'owner', 2)
    db.seedUser('user3', hashPassword('UserThree-test'), 'member', 3)

    const server = createApp(db).listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    const address = server.address()
    const baseUrl = `http://127.0.0.1:${address.port}`

    try {
        await run(baseUrl)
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

test('Login issues owner/member tenant-scoped tokens and rejects invalid credentials', async () => {
    await withServer(async baseUrl => {
        const { response, body } = await login(
            baseUrl,
            'user1',
            'UserOne-test'
        )

        assert.equal(response.status, 200)
        assert.equal(body.clientId, 1)
        assert.ok(body.token)
        assert.equal(body.role, 'member')
        const claims = verifyToken(body.token)
        assert.equal(claims.role, 'member')
        assert.equal(claims.clientId, 1)

        const expiredToken = jwt.sign({
            userId: claims.userId,
            clientId: claims.clientId,
            role: claims.role
        }, process.env.TOKEN_SECRET, { expiresIn: -1 })
        const expired = await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(expiredToken)
        })
        assert.equal(expired.status, 401)


        const invalidLogin = await login(
            baseUrl,
            'user1',
            'wrong-password'
        )
        assert.equal(invalidLogin.response.status, 401)

        const unauthenticated = await fetch(`${baseUrl}/api/games`)
        assert.equal(unauthenticated.status, 401)

        const invalidToken = await fetch(`${baseUrl}/api/games`, {
            headers: { Authorization: 'Bearer invalid-token' }
        })
        assert.equal(invalidToken.status, 401)

        const removedAdminEndpoint = await fetch(`${baseUrl}/api/admin`, {
            headers: authHeaders(body.token)
        })
        assert.equal(removedAdminEndpoint.status, 404)

        const owner = (await login(baseUrl, 'admin1', 'AdminOne-test')).body
        assert.equal(owner.role, 'owner')
        const ownerClaims = verifyToken(owner.token)
        assert.equal(ownerClaims.role, 'owner')
    })
})

test('Game reads and writes always use the authenticated client', async () => {
    await withServer(async baseUrl => {
        const clientOne = (await login(
            baseUrl,
            'user1',
            'UserOne-test'
        )).body.token
        const clientTwo = (await login(
            baseUrl,
            'user2',
            'UserTwo-test'
        )).body.token
        const added = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(clientOne),
            body: JSON.stringify({
                name: 'Client One Game',
                gamePath: 'D:\\Remote Games\\Game.exe',
                clientId: 2
            })
        })

        assert.equal(added.status, 201)

        const clientOneGames = await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(clientOne)
        })
        const clientTwoGames = await fetch(`${baseUrl}/api/games`, {
            headers: authHeaders(clientTwo)
        })

        assert.equal((await clientOneGames.json()).length, 1)
        assert.deepEqual(await clientTwoGames.json(), [])
    })
})

test('Only owners can update settings for their own tenant', async () => {
    await withServer(async baseUrl => {
        const userOne = (await login(
            baseUrl,
            'user1',
            'UserOne-test'
        )).body.token
        const userTwo = (await login(
            baseUrl,
            'user2',
            'UserTwo-test'
        )).body.token

        const userSettings = await fetch(`${baseUrl}/api/settings`, {
            headers: authHeaders(userOne)
        })
        assert.deepEqual(await userSettings.json(), { maxGames: 1000 })

        const denied = await fetch(`${baseUrl}/api/settings`, {
            method: 'PUT',
            headers: authHeaders(userOne),
            body: JSON.stringify({ maxGames: 7 })
        })
        assert.equal(denied.status, 403)

        const ownerOne = (await login(baseUrl, 'admin1', 'AdminOne-test')).body.token
        const updatedSettings = await fetch(`${baseUrl}/api/settings`, {
            method: 'PUT',
            headers: authHeaders(ownerOne),
            body: JSON.stringify({ maxGames: 2, clientId: 2 })
        })
        assert.equal(updatedSettings.status, 200)
        assert.deepEqual(await updatedSettings.json(), { maxGames: 2 })

        const otherUserSettings = await fetch(`${baseUrl}/api/settings`, {
            headers: authHeaders(userTwo)
        })
        assert.deepEqual(await otherUserSettings.json(), { maxGames: 1000 })

        const invalidSettings = await fetch(`${baseUrl}/api/settings`, {
            method: 'PUT',
            headers: authHeaders(ownerOne),
            body: JSON.stringify({ maxGames: 0 })
        })
        assert.equal(invalidSettings.status, 400)
    })
})

test('Members and owners can delete games only from their own tenant', async () => {
    await withServer(async baseUrl => {
        const userOne = (await login(
            baseUrl,
            'user1',
            'UserOne-test'
        )).body.token
        const ownerOne = (await login(baseUrl, 'admin1', 'AdminOne-test')).body.token
        const ownerTwo = (await login(baseUrl, 'admin2', 'AdminTwo-test')).body.token

        const limit = await fetch(`${baseUrl}/api/settings`, {
            method: 'PUT',
            headers: authHeaders(ownerOne),
            body: JSON.stringify({ maxGames: 1 })
        })
        assert.equal(limit.status, 200)

        const firstGame = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(userOne),
            body: JSON.stringify({
                name: 'First Game',
                gamePath: 'D:\\Remote Games\\First.exe'
            })
        })
        assert.equal(firstGame.status, 201)

        const duplicateGame = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(userOne),
            body: JSON.stringify({
                name: 'First Game',
                gamePath: 'D:\\Remote Games\\Different.exe'
            })
        })
        assert.equal(duplicateGame.status, 409)

        const limitedGame = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(userOne),
            body: JSON.stringify({
                name: 'Second Game',
                gamePath: 'D:\\Remote Games\\Second.exe'
            })
        })
        assert.equal(limitedGame.status, 409)

        const crossTenantRead = await fetch(`${baseUrl}/api/games/1`, {
            headers: authHeaders(ownerTwo)
        })
        assert.equal(crossTenantRead.status, 404)
        const crossTenantDelete = await fetch(`${baseUrl}/api/games/1`, {
            method: 'DELETE',
            headers: authHeaders(ownerTwo)
        })
        assert.equal(crossTenantDelete.status, 404)

        const memberDelete = await fetch(`${baseUrl}/api/games/1`, {
            method: 'DELETE',
            headers: authHeaders(userOne)
        })
        assert.equal(memberDelete.status, 200)

        const replacementGame = await fetch(`${baseUrl}/api/games`, {
            method: 'POST',
            headers: authHeaders(userOne),
            body: JSON.stringify({
                name: 'Replacement Game',
                gamePath: 'D:\\Remote Games\\Replacement.exe'
            })
        })
        assert.equal(replacementGame.status, 201)

        const ownerDelete = await fetch(`${baseUrl}/api/games/2`, {
            method: 'DELETE',
            headers: authHeaders(ownerOne)
        })
        assert.equal(ownerDelete.status, 200)
    })
})

test('API remains stateless and keeps health public', async () => {
    await withServer(async baseUrl => {
        const health = await fetch(`${baseUrl}/api/health`)
        assert.equal(health.status, 200)
        assert.deepEqual(await health.json(), { status: 'OK' })

        const { body } = await login(
            baseUrl,
            'user1',
            'UserOne-test'
        )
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
    db.seedClient(1, 'Client One')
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

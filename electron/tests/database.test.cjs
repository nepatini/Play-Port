const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const Database = require('better-sqlite3')
const { createDatabase } = require('../database.cjs')

function setup() {
    const folder = fs.mkdtempSync(
        path.join(os.tmpdir(), 'playport-test-')
    )

    const db = createDatabase(path.join(folder, 'test.db'))
    const exePath = path.join(folder, 'TestGame.exe')
    const secondPath = path.join(folder, 'SecondGame.exe')

    fs.writeFileSync(exePath, '')
    fs.writeFileSync(secondPath, '')

    return {
        db,
        exePath,
        secondPath,
        cleanup() {
            db.close()
            fs.rmSync(folder, { recursive: true, force: true })
        }
    }
}

test('Game is added successfully', () => {
    const { db, exePath, cleanup } = setup()

    try {
        const result = db.addGame('TestGame', exePath, 1)

        assert.equal(result, 'success')
        assert.equal(db.getGames(1).length, 1)
    } finally {
        cleanup()
    }
})

test('Duplicate game is rejected', () => {
    const { db, exePath, cleanup } = setup()

    try {
        db.addGame('TestGame', exePath, 1)

        const result = db.addGame('TestGame', exePath, 1)

        assert.equal(result, 'duplicate')
        assert.equal(db.getGames(1).length, 1)
    } finally {
        cleanup()
    }
})

test('Reimporting a duplicate refreshes its platform launch metadata', () => {
    const { db, exePath, cleanup } = setup()

    try {
        assert.equal(
            db.addGame('Old record', exePath, 1, {
                platform: 'Unknown',
                appId: null
            }),
            'success'
        )

        assert.equal(
            db.addGame('Grand Theft Auto V', exePath, 1, {
                platform: 'Rockstar Games',
                appId: 'gta5',
                launchTarget: exePath,
                launchType: 'platform'
            }),
            'duplicate'
        )

        const [game] = db.getGames(1)
        assert.equal(db.getGames(1).length, 1)
        assert.equal(game.name, 'Grand Theft Auto V')
        assert.equal(game.platform, 'Rockstar Games')
        assert.equal(game.appId, 'gta5')
        assert.equal(game.launchType, 'platform')
    } finally {
        cleanup()
    }
})

test('Invalid game path is rejected', () => {
    const { db, cleanup } = setup()

    try {
        const result = db.addGame(
            'FakeGame',
            'C:\\NotExisting\\FakeGame.exe',
            1
        )

        assert.equal(result, 'invalid')
        assert.equal(db.getGames(1).length, 0)
    } finally {
        cleanup()
    }
})

test('Clients have separate games', () => {
    const { db, exePath, cleanup } = setup()

    try {
        db.addGame('TestGame', exePath, 1)

        assert.equal(db.getGames(1).length, 1)
        assert.equal(db.getGames(2).length, 0)

        const deleted = db.deleteGame(db.getGames(1)[0].id, 2)

        assert.equal(deleted, false)
        assert.equal(db.getGames(1).length, 1)
    } finally {
        cleanup()
    }
})

test('Same name with different path is rejected', () => {
    const { db, exePath, secondPath, cleanup } = setup()

    try {
        db.addGame('TestGame', exePath, 1)

        const result = db.addGame('testgame', secondPath, 1)

        assert.equal(result, 'duplicate')
        assert.equal(db.getGames(1).length, 1)
    } finally {
        cleanup()
    }
})

test('Same game can belong to different clients', () => {
    const { db, exePath, cleanup } = setup()

    try {
        const result1 = db.addGame('TestGame', exePath, 1)
        const result2 = db.addGame('TestGame', exePath, 2)

        assert.equal(result1, 'success')
        assert.equal(result2, 'success')
        assert.equal(db.getGames(1).length, 1)
        assert.equal(db.getGames(2).length, 1)
    } finally {
        cleanup()
    }
})

test('Platform metadata is saved and returned from the game record', () => {
    const { db, exePath, cleanup } = setup()

    try {
        const result = db.addGame('Steam Game', exePath, 1, {
            platform: 'Steam',
            appId: '440',
            launchTarget: '440',
            launchType: 'steam'
        })

        assert.equal(result, 'success')
        assert.deepEqual(
            Object.fromEntries(
                Object.entries(db.getGames(1)[0]).filter(([key]) =>
                    ['platform', 'appId', 'launchTarget', 'launchType']
                        .includes(key)
                )
            ),
            {
                platform: 'Steam',
                appId: '440',
                launchTarget: '440',
                launchType: 'steam'
            }
        )
    } finally {
        cleanup()
    }
})

test('Epic launch metadata is stored only for the allowlisted launcher URI', () => {
    const { db, exePath, secondPath, cleanup } = setup()

    try {
        const target =
            'com.epicgames.launcher://apps/ns%3Acatalog%3Aartifact?action=launch&silent=true'
        assert.equal(
            db.addGame('Epic Game', exePath, 1, {
                platform: 'Epic Games',
                appId: 'epic-app',
                launchTarget: target,
                launchType: 'epic'
            }),
            'success'
        )
        assert.equal(db.getGames(1)[0].launchTarget, target)

        assert.equal(
            db.addGame('Invalid Epic Game', secondPath, 1, {
                platform: 'Epic Games',
                appId: 'invalid-app',
                launchTarget: 'javascript:alert(1)',
                launchType: 'epic'
            }),
            'invalid'
        )
    } finally {
        cleanup()
    }
})

test('Old game tables are migrated without losing existing rows', () => {
    const folder = fs.mkdtempSync(
        path.join(os.tmpdir(), 'playport-migration-test-')
    )
    const databasePath = path.join(folder, 'legacy.db')
    const legacyDatabase = new Database(databasePath)

    legacyDatabase.exec(`
        CREATE TABLE clients (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
        );
        INSERT INTO clients (id, name) VALUES (1, 'Client');
        CREATE TABLE games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            gamePath TEXT NOT NULL,
            clientId INTEGER NOT NULL
        );
    `)
    legacyDatabase.prepare(
        'INSERT INTO games (name, gamePath, clientId) VALUES (?, ?, ?)'
    ).run('Old Game', 'C:\\Games\\Old.exe', 1)
    legacyDatabase.close()

    const db = createDatabase(databasePath)

    try {
        const game = db.getGames(1)[0]

        assert.equal(game.name, 'Old Game')
        assert.equal(game.gamePath, 'C:\\Games\\Old.exe')
        assert.equal(game.platform, null)
        assert.equal(game.appId, null)
        assert.equal(game.launchTarget, null)
        assert.equal(game.launchType, null)
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Duplicate checks normalize paths and allow different platforms', () => {
    const { db, exePath, secondPath, cleanup } = setup()

    try {
        assert.equal(
            db.addGame('Steam Game', exePath, 1, {
                platform: 'Steam',
                appId: '440'
            }),
            'success'
        )
        assert.equal(
            db.addGame('Same path', exePath.replace(/\\/g, '/'), 1, {
                platform: 'Steam',
                appId: '441'
            }),
            'duplicate'
        )
        assert.equal(
            db.addGame('Steam duplicate app', secondPath, 1, {
                platform: 'Steam',
                appId: '440'
            }),
            'duplicate'
        )
        assert.equal(
            db.addGame('Same game on GOG', exePath, 1, {
                platform: 'GOG',
                appId: '440'
            }),
            'success'
        )
    } finally {
        cleanup()
    }
})

test('Client game limit is preserved', () => {
    const { db, exePath, secondPath, cleanup } = setup()

    try {
        db.seedClient(1, 'Client')
        db.updateLimit(1, 1)
        assert.equal(db.addGame('First', exePath, 1), 'success')
        assert.equal(db.addGame('Second', secondPath, 1), 'limit')
        assert.equal(db.getGames(1).length, 1)
    } finally {
        cleanup()
    }
})

test('Server database mode validates paths without checking local files', () => {
    const folder = fs.mkdtempSync(
        path.join(os.tmpdir(), 'playport-server-db-test-')
    )
    const db = createDatabase(
        path.join(folder, 'server.db'),
        { validateLocalPath: false }
    )

    try {
        db.seedClient(1, 'Client')
        assert.equal(
            db.addGame(
                'Remote Game',
                'D:\\Remote Games\\Game.exe',
                1
            ),
            'success'
        )
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})
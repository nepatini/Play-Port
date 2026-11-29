const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const SQLite = require('better-sqlite3')
const { createDatabase } = require('../../electron/database.cjs')
const { checkPassword } = require('../auth.cjs')
const { seedDatabase } = require('../seed.cjs')

test('Demo account seeding requires environment passwords and stores hashes', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-seed-test-'))
    const db = createDatabase(path.join(folder, 'test.db'))

    try {
        assert.throws(
            () => seedDatabase(db, {}),
            error => {
                assert.match(error.message, /USER1_PASSWORD/)
                assert.match(error.message, /USER2_PASSWORD/)
                assert.match(error.message, /USER3_PASSWORD/)
                return true
            }
        )

        const passwords = {
            USER1_PASSWORD: 'user-one-test',
            USER2_PASSWORD: 'user-two-test',
            USER3_PASSWORD: 'user-three-test'
        }
        seedDatabase(db, passwords)

        for (const [index, username] of ['user1', 'user2', 'user3'].entries()) {
            const user = db.getUser(username)
            const password = passwords[`USER${index + 1}_PASSWORD`]

            assert.ok(user)
            assert.notEqual(user.password, password)
            assert.equal(checkPassword(password, user.password), true)
            assert.equal(user.clientId, index + 1)
            assert.equal(Object.hasOwn(user, 'role'), false)
        }

        assert.equal(db.getUser('admin1'), null)
        assert.equal(db.getUser('admin2'), null)
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Existing user data survives removal of the legacy role column', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-role-migration-'))
    const databasePath = path.join(folder, 'test.db')
    const legacyDb = new SQLite(databasePath)

    legacyDb.exec(`
        CREATE TABLE clients (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            maxGames INTEGER NOT NULL DEFAULT 1000
        );
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        );
        INSERT INTO clients (id, name) VALUES (1, 'Client 1');
        INSERT INTO users (username, password, role, clientId)
        VALUES ('user1', 'existing-hash', 'admin', 1);
    `)
    legacyDb.close()

    let db = createDatabase(databasePath)
    let migratedDb

    try {
        assert.deepEqual(db.getUser('user1'), {
            id: 1,
            username: 'user1',
            password: 'existing-hash',
            clientId: 1
        })

        db.close()
        db = null
        migratedDb = new SQLite(databasePath)
        const columns = migratedDb.pragma('table_info(users)')
            .map(column => column.name)
        assert.equal(columns.includes('role'), false)
    } finally {
        if (db) {
            db.close()
        }
        if (migratedDb) {
            migratedDb.close()
        }
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

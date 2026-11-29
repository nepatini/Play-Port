const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const SQLite = require('better-sqlite3')
const { createDatabase } = require('../../electron/database.cjs')
const { checkPassword } = require('../auth.cjs')
const { seedDatabase } = require('../seed.cjs')

const passwords = {
    ADMIN1_PASSWORD: 'admin-one-test',
    USER1_PASSWORD: 'user-one-test',
    ADMIN2_PASSWORD: 'admin-two-test',
    USER2_PASSWORD: 'user-two-test'
}

test('Demo account seeding creates role-correct accounts and keeps existing passwords', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-seed-test-'))
    const db = createDatabase(path.join(folder, 'test.db'))

    try {
        assert.throws(
            () => seedDatabase(db, {}),
            error => {
                for (const key of Object.keys(passwords)) {
                    assert.match(error.message, new RegExp(key))
                }
                return true
            }
        )

        seedDatabase(db, passwords)

        const accountDetails = [
            ['admin1', 'owner', 1, 'ADMIN1_PASSWORD'],
            ['user1', 'member', 1, 'USER1_PASSWORD'],
            ['admin2', 'owner', 2, 'ADMIN2_PASSWORD'],
            ['user2', 'member', 2, 'USER2_PASSWORD']
        ]
        const originalHashes = new Map()

        for (const [username, role, clientId, passwordKey] of accountDetails) {
            const user = db.getUser(username)
            assert.ok(user)
            assert.equal(user.role, role)
            assert.equal(user.clientId, clientId)
            assert.notEqual(user.password, passwords[passwordKey])
            assert.equal(checkPassword(passwords[passwordKey], user.password), true)
            originalHashes.set(username, user.password)
        }

        db.updateUserRole('admin1', 1, 'member')
        seedDatabase(db, {
            ADMIN1_PASSWORD: 'replacement-password',
            USER1_PASSWORD: 'replacement-password',
            ADMIN2_PASSWORD: 'replacement-password',
            USER2_PASSWORD: 'replacement-password'
        })

        assert.equal(db.getUser('admin1').role, 'owner')
        for (const [username, hash] of originalHashes) {
            assert.equal(db.getUser(username).password, hash)
        }
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Role migration preserves data and assigns the owner role to known owner accounts', () => {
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
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        );
        INSERT INTO clients (id, name) VALUES (1, 'Client 1'), (2, 'Client 2');
        INSERT INTO users (username, password, clientId)
        VALUES
            ('admin1', 'admin-hash', 1),
            ('user1', 'member-hash', 1),
            ('admin2', 'second-admin-hash', 2),
            ('user2', 'second-member-hash', 2),
            ('existing-user', 'existing-hash', 1);
    `)
    legacyDb.close()

    const db = createDatabase(databasePath)
    const migratedDb = new SQLite(databasePath)

    try {
        const users = [
            ['admin1', 'owner', 'admin-hash', 1],
            ['user1', 'member', 'member-hash', 1],
            ['admin2', 'owner', 'second-admin-hash', 2],
            ['user2', 'member', 'second-member-hash', 2],
            ['existing-user', 'member', 'existing-hash', 1]
        ]

        for (const [username, role, password, clientId] of users) {
            assert.deepEqual(db.getUser(username), {
                id: db.getUser(username).id,
                username,
                password,
                role,
                clientId
            })
        }

        const columns = migratedDb.pragma('table_info(users)')
            .map(column => column.name)
        assert.equal(columns.includes('role'), true)
    } finally {
        migratedDb.close()
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Old admin/member role constraints migrate to owner/member without losing accounts', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-old-role-migration-'))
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
            role TEXT NOT NULL DEFAULT 'member'
                CHECK (role IN ('admin', 'member')),
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        );
        INSERT INTO clients (id, name) VALUES (1, 'Client 1');
        INSERT INTO users (username, password, role, clientId)
        VALUES
            ('owner-account', 'owner-hash', 'admin', 1),
            ('member-account', 'member-hash', 'member', 1);
    `)
    legacyDb.close()

    const db = createDatabase(databasePath)

    try {
        assert.equal(db.getUser('owner-account').role, 'owner')
        assert.equal(db.getUser('owner-account').password, 'owner-hash')
        assert.equal(db.getUser('member-account').role, 'member')
        assert.equal(db.getUser('member-account').password, 'member-hash')
        assert.throws(
            () => db.updateUserRole('owner-account', 1, 'admin'),
            /CHECK constraint failed/
        )
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Demo seeding rejects accounts already assigned to a different client', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-seed-conflict-'))
    const db = createDatabase(path.join(folder, 'test.db'))

    try {
        db.seedClient(9, 'Other Client')
        db.seedUser('admin1', 'existing-hash', 'owner', 9)

        assert.throws(
            () => seedDatabase(db, passwords),
            /Demo account belongs to another client: admin1/
        )
        assert.equal(db.getUser('admin1').password, 'existing-hash')
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

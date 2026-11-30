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
    ADMIN_PASSWORD: 'admin-test-password',
    USER1_PASSWORD: 'user-one-test-password',
    USER2_PASSWORD: 'user-two-test-password',
    USER3_PASSWORD: 'user-three-test-password'
}

test('Demo seeding creates one admin and three members without replacing passwords', () => {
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
            ['admin', 'admin', 1, 'ADMIN_PASSWORD'],
            ['user1', 'member', 1, 'USER1_PASSWORD'],
            ['user2', 'member', 2, 'USER2_PASSWORD'],
            ['user3', 'member', 3, 'USER3_PASSWORD']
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

        assert.equal(
            db.getClients().map(client => client.name).join(', '),
            'Client 1, Client 2, Client 3'
        )

        db.setAdmin('user1', 1)
        seedDatabase(db, passwords)
        assert.equal(db.getUser('user1').role, 'member')
        assert.equal(db.getUser('admin').role, 'admin')

        for (const [username, hash] of originalHashes) {
            assert.equal(db.getUser(username).password, hash)
        }
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Owner role migration preserves all tenant data and constrains roles to admin/member', () => {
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
            role TEXT NOT NULL DEFAULT 'member'
                CHECK (role IN ('owner', 'member')),
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        );
        CREATE TABLE games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            gamePath TEXT NOT NULL,
            clientId INTEGER NOT NULL
        );
        INSERT INTO clients (id, name, maxGames)
        VALUES (1, 'Client 1', 17), (2, 'Client 2', 23);
        INSERT INTO users (username, password, role, clientId)
        VALUES
            ('old-owner-1', 'owner-hash-1', 'owner', 1),
            ('member-1', 'member-hash-1', 'member', 1),
            ('old-owner-2', 'owner-hash-2', 'owner', 2);
        INSERT INTO games (name, gamePath, clientId)
        VALUES ('Game One', 'D:\\Games\\one.exe', 1),
               ('Game Two', 'D:\\Games\\two.exe', 2);
    `)
    legacyDb.close()

    const db = createDatabase(databasePath)
    const migratedDb = new SQLite(databasePath)

    try {
        assert.equal(db.getUser('old-owner-1').role, 'member')
        assert.equal(db.getUser('old-owner-1').clientId, 1)
        assert.equal(db.getUser('old-owner-1').password, 'owner-hash-1')
        assert.equal(db.getUser('member-1').role, 'member')
        assert.equal(db.getUser('old-owner-2').role, 'member')
        assert.equal(db.getUser('old-owner-2').clientId, 2)

        assert.deepEqual(db.getClients(), [
            { id: 1, name: 'Client 1', maxGames: 17, currentGames: 1 },
            { id: 2, name: 'Client 2', maxGames: 23, currentGames: 1 }
        ])
        assert.equal(db.getGames(1)[0].name, 'Game One')
        assert.equal(db.getGames(2)[0].name, 'Game Two')

        const roleCheck = migratedDb.prepare(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
        ).get().sql
        assert.match(roleCheck, /'admin'/)
        assert.match(roleCheck, /'member'/)
        assert.doesNotMatch(roleCheck, /'owner'/)
        assert.throws(
            () => db.updateUserRole('old-owner-1', 1, 'owner'),
            /CHECK constraint failed/
        )
    } finally {
        migratedDb.close()
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Existing admin/member schemas retain only one admin role', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-admin-migration-'))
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
        VALUES ('admin', 'admin-hash', 'admin', 1),
               ('another-admin', 'other-hash', 'admin', 1);
    `)
    legacyDb.close()

    const db = createDatabase(databasePath)
    const migratedDb = new SQLite(databasePath)

    try {
        assert.equal(db.getUser('admin').role, 'admin')
        assert.equal(db.getUser('another-admin').role, 'member')
        assert.throws(() => {
            migratedDb.prepare(
                'UPDATE users SET role = ? WHERE username = ?'
            ).run('admin', 'another-admin')
        }, /UNIQUE constraint failed/)
    } finally {
        migratedDb.close()
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Demo seeding rejects accounts already assigned to another client', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-seed-conflict-'))
    const db = createDatabase(path.join(folder, 'test.db'))

    try {
        db.seedClient(9, 'Other Client')
        db.seedUser('admin', 'existing-hash', 'member', 9)

        assert.throws(
            () => seedDatabase(db, passwords),
            /Demo account belongs to another client: admin/
        )
        assert.equal(db.getUser('admin').password, 'existing-hash')
    } finally {
        db.close()
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

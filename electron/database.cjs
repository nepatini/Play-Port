const Database = require('better-sqlite3')
const path = require('path')
const { initializeSchema } = require('./database/schema.cjs')
const { createGameStore } = require('./database/games.cjs')

function createDatabase(filePath, optionsOrValidator = {}) {
    const options = typeof optionsOrValidator === 'function'
        ? { validatePath: optionsOrValidator }
        : optionsOrValidator || {}
    const db = new Database(filePath)
    initializeSchema(db)

    function seedClient(id, name) {
        db.prepare(
            'INSERT OR IGNORE INTO clients (id, name) VALUES (?, ?)'
        ).run(id, name)
    }

    function getClient(id) {
        return db.prepare(
            'SELECT id, name, maxGames FROM clients WHERE id = ?'
        ).get(id) || null
    }

    function updateLimit(clientId, maxGames) {
        db.prepare(
            'UPDATE clients SET maxGames = ? WHERE id = ?'
        ).run(maxGames, clientId)

        return getClient(clientId)
    }

    function seedUser(username, password, role, clientId) {
        db.prepare(`
            INSERT INTO users (username, password, role, clientId)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(username) DO NOTHING
        `).run(username, password, role, clientId)
    }

    function updateUserRole(username, clientId, role) {
        db.prepare('UPDATE users SET role = ? WHERE username = ? AND clientId = ?')
            .run(role, username, clientId)
    }

    function getUser(username) {
        return db.prepare(`
            SELECT id, username, password, role, clientId
            FROM users
            WHERE username = ?
        `).get(username) || null
    }

    function getUserById(id) {
        return db.prepare(`
            SELECT id, username, role, clientId
            FROM users
            WHERE id = ?
        `).get(id) || null
    }

    function close() {
        db.close()
    }

    return {
        seedClient,
        getClient,
        updateLimit,
        seedUser,
        updateUserRole,
        getUser,
        getUserById,
        ...createGameStore(db, options, getClient),
        close
    }
}

let database

function getDatabase() {
    if (!database) {
        const { app } = require('electron')
        const dbPath = path.join(app.getPath('userData'), 'playport.db')
        database = createDatabase(dbPath)
    }

    return database
}

module.exports = {
    createDatabase,
    getGames: (...args) => getDatabase().getGames(...args),
    getGame: (...args) => getDatabase().getGame(...args),
    addGame: (...args) => getDatabase().addGame(...args),
    deleteGame: (...args) => getDatabase().deleteGame(...args)
}

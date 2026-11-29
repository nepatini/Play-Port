const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')
const { app } = require('electron')

function createDatabase(filePath, validatePath) {
    const db = new Database(filePath)

    db.prepare(`
        CREATE TABLE IF NOT EXISTS clients (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            maxGames INTEGER NOT NULL DEFAULT 1000
        )
    `).run()

    db.prepare(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            clientId INTEGER NOT NULL,
            FOREIGN KEY(clientId) REFERENCES clients(id)
        )
    `).run()

    db.prepare(`
        CREATE TABLE IF NOT EXISTS games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            gamePath TEXT NOT NULL,
            clientId INTEGER NOT NULL
        )
    `).run()

    db.prepare('CREATE INDEX IF NOT EXISTS games_client ON games(clientId)').run()

    function seedClient(id, name) {
        db.prepare('INSERT OR IGNORE INTO clients (id, name) VALUES (?, ?)').run(id, name)
    }

    function getClient(id) {
        return db.prepare('SELECT id, name, maxGames FROM clients WHERE id = ?').get(id) || null
    }

    function updateLimit(clientId, maxGames) {
        db.prepare('UPDATE clients SET maxGames = ? WHERE id = ?').run(maxGames, clientId)
        return getClient(clientId)
    }

    function seedUser(username, password, role, clientId) {
        db.prepare(
            'INSERT OR IGNORE INTO users (username, password, role, clientId) VALUES (?, ?, ?, ?)'
        ).run(username, password, role, clientId)
    }

    function getUser(username) {
        return db.prepare(
            'SELECT id, username, password, role, clientId FROM users WHERE username = ?'
        ).get(username) || null
    }

    function getUserById(id) {
        return db.prepare(
            'SELECT id, username, role, clientId FROM users WHERE id = ?'
        ).get(id) || null
    }

    function getGames(clientId) {
        return db.prepare(
            'SELECT * FROM games WHERE clientId = ?'
        ).all(clientId)
    }

    function getGame(gameId, clientId) {
        return db.prepare(
            'SELECT * FROM games WHERE id = ? AND clientId = ?'
        ).get(gameId, clientId) || null
    }

    function addGame(name, gamePath, clientId) {
        name = name.trim()
        gamePath = gamePath.trim()

        const validPath = validatePath
            ? validatePath(gamePath)
            : gamePath.toLowerCase().endsWith('.exe') && fs.existsSync(gamePath)

        if (name === '' || !validPath) {
            return 'invalid'
        }

        const games = getGames(clientId)

        for (const game of games) {
            if (game.name.toLowerCase() === name.toLowerCase()) {
                return 'duplicate'
            }

            if (game.gamePath.toLowerCase() === gamePath.toLowerCase()) {
                return 'duplicate'
            }
        }

        const client = getClient(clientId)
        if (client && games.length >= client.maxGames) {
            return 'limit'
        }

        db.prepare(
            'INSERT INTO games (name, gamePath, clientId) VALUES (?, ?, ?)'
        ).run(name, gamePath, clientId)

        return 'success'
    }

    function deleteGame(gameId, clientId) {
        const result = db.prepare(
            'DELETE FROM games WHERE id = ? AND clientId = ?'
        ).run(gameId, clientId)

        return result.changes > 0
    }

    function close() {
        db.close()
    }

    return {
        seedClient,
        getClient,
        updateLimit,
        seedUser,
        getUser,
        getUserById,
        getGames,
        getGame,
        addGame,
        deleteGame,
        close
    }
}

let database

function getDatabase() {
    if (!database) {
        const dbPath = path.join(app.getPath('userData'), 'playport.db')
        database = createDatabase(dbPath)
    }

    return database
}

module.exports = {
    createDatabase,
    getGames: (...args) => getDatabase().getGames(...args),
    addGame: (...args) => getDatabase().addGame(...args),
    deleteGame: (...args) => getDatabase().deleteGame(...args)
}
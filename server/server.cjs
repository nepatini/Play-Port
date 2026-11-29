require('dotenv').config()

const express = require('express')
const path = require('path')
const { createDatabase } = require('../electron/database.cjs')
const { seedDatabase } = require('./seed.cjs')
const { checkPassword, createToken, authenticate, requireAdmin } = require('./auth.cjs')

const app = express()
const PORT = process.env.PORT || 3000

const dbPath = process.env.DB_PATH || path.join(__dirname, 'playport.db')
const db = createDatabase(dbPath)

if (process.env.SEED_DEMO === 'true') {
    seedDatabase(db)
}

app.use(express.json())

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK' })
})

app.post('/api/login', (req, res) => {
    const { username, password } = req.body || {}

    if (typeof username !== 'string' || typeof password !== 'string' ||
        !username.trim() || !password) {
        return res.status(400).json({
            message: 'Enter username and password'
        })
    }

    const user = db.getUser(username)

    if (!user || !checkPassword(password, user.password)) {
        return res.status(401).json({
            message: 'Invalid username or password'
        })
    }

    const token = createToken(user)

    res.json({
        token: token,
        username: user.username,
        role: user.role,
        clientId: user.clientId
    })
})

app.get('/api/games', authenticate, (req, res) => {
    const games = db.getGames(req.user.clientId)
    res.json(games)
})

app.get('/api/admin', authenticate, requireAdmin, (req, res) => {
    res.json({
        message: 'Admin access granted'
    })
})

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
})
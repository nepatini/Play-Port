const express = require('express')
const { createAuthRouter } = require('./routes/auth.cjs')
const { createGamesRouter } = require('./routes/games.cjs')
const { createSettingsRouter } = require('./routes/settings.cjs')
const { authenticate } = require('./middleware/authenticate.cjs')
const { requireAdmin } = require('./middleware/requireAdmin.cjs')

function createApp(db) {
    const app = express()

    app.use(express.json())

    app.get('/api/health', (req, res) => {
        res.json({ status: 'OK' })
    })

    app.get('/api/admin', authenticate, requireAdmin, (req, res) => {
        res.json({
            message: 'Admin access granted'
        })
    })

    app.use('/api', createAuthRouter(db))
    app.use('/api/games', createGamesRouter(db))
    app.use('/api/settings', createSettingsRouter(db))

    return app
}

module.exports = { createApp }

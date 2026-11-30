const express = require('express')
const { createAuthRouter } = require('./routes/auth.cjs')
const { createGamesRouter } = require('./routes/games.cjs')
const { createSettingsRouter } = require('./routes/settings.cjs')
const { createAdminClientsRouter } = require('./routes/adminClients.cjs')

function createApp(db) {
    const app = express()

    app.use(express.json())

    app.get('/api/health', (req, res) => {
        res.json({ status: 'OK' })
    })

    app.use('/api', createAuthRouter(db))
    app.use('/api/games', createGamesRouter(db))
    app.use('/api/settings', createSettingsRouter(db))
    app.use('/api/admin/clients', createAdminClientsRouter(db))

    return app
}

module.exports = { createApp }

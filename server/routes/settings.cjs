const express = require('express')
const { createAuthenticate } = require('../middleware/authenticate.cjs')
const { requireAdmin } = require('../middleware/requireAdmin.cjs')

function createSettingsRouter(db) {
    const router = express.Router()
    router.use(createAuthenticate(db))

    router.get('/', (req, res) => {
        const client = db.getClientSettings(req.user.clientId)

        if (!client) {
            return res.status(404).json({
                message: 'Client settings not found'
            })
        }

        res.json({
            username: req.user.username,
            clientId: client.id,
            clientName: client.name,
            currentGames: client.currentGames,
            maxGames: client.maxGames
        })
    })

    router.put('/', requireAdmin, (req, res) => {
        const { maxGames } = req.body || {}

        if (!Number.isInteger(maxGames) || maxGames < 1) {
            return res.status(400).json({
                message: 'maxGames must be a positive integer'
            })
        }

        const client = db.updateLimit(req.user.clientId, maxGames)

        if (!client) {
            return res.status(404).json({
                message: 'Client settings not found'
            })
        }

        res.json({ maxGames: client.maxGames })
    })

    return router
}

module.exports = { createSettingsRouter }

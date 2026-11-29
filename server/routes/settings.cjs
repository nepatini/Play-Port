const express = require('express')
const { authenticate } = require('../middleware/authenticate.cjs')
const { requireAdmin } = require('../middleware/requireAdmin.cjs')

function createSettingsRouter(db) {
    const router = express.Router()

    router.get('/', authenticate, (req, res) => {
        const client = db.getClient(req.user.clientId)

        if (!client) {
            return res.status(404).json({
                message: 'Client settings not found'
            })
        }

        res.json({ maxGames: client.maxGames })
    })

    router.put('/', authenticate, requireAdmin, (req, res) => {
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

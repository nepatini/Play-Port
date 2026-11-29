const express = require('express')
const { createAuthenticate } = require('../middleware/authenticate.cjs')
const { requireOwner } = require('../middleware/requireOwner.cjs')

function createSettingsRouter(db) {
    const router = express.Router()
    router.use(createAuthenticate(db))

    router.get('/', (req, res) => {
        const client = db.getClient(req.user.clientId)

        if (!client) {
            return res.status(404).json({
                message: 'Client settings not found'
            })
        }

        res.json({ maxGames: client.maxGames })
    })

    router.put('/', requireOwner, (req, res) => {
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

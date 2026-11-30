const express = require('express')
const { createAuthenticate } = require('../middleware/authenticate.cjs')
const { requireAdmin } = require('../middleware/requireAdmin.cjs')

function createAdminClientsRouter(db) {
    const router = express.Router()
    router.use(createAuthenticate(db), requireAdmin)

    router.get('/', (req, res) => {
        res.json(db.getClients())
    })

    router.put('/:id/settings', (req, res) => {
        const clientId = Number(req.params.id)
        const { maxGames } = req.body || {}

        if (!Number.isSafeInteger(clientId) || clientId <= 0) {
            return res.status(400).json({ message: 'Invalid client ID' })
        }

        if (!Number.isSafeInteger(maxGames) || maxGames < 1) {
            return res.status(400).json({
                message: 'maxGames must be a positive integer'
            })
        }

        if (!db.updateLimit(clientId, maxGames)) {
            return res.status(404).json({ message: 'Client not found' })
        }

        res.json(db.getClientSettings(clientId))
    })

    return router
}

module.exports = { createAdminClientsRouter }

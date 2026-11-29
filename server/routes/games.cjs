const express = require('express')
const { authenticate } = require('../middleware/authenticate.cjs')
const { requireAdmin } = require('../middleware/requireAdmin.cjs')

function createGamesRouter(db) {
    const router = express.Router()

    router.get('/', authenticate, (req, res) => {
        res.json(db.getGames(req.user.clientId))
    })

    router.post('/', authenticate, (req, res) => {
        const {
            name,
            gamePath,
            platform,
            appId,
            launchTarget,
            launchType
        } = req.body || {}
        const metadata = { platform, appId, launchTarget, launchType }
        const invalidMetadata = Object.values(metadata).some(value =>
            value !== undefined &&
            value !== null &&
            typeof value !== 'string'
        )

        if (
            typeof name !== 'string' ||
            typeof gamePath !== 'string' ||
            invalidMetadata
        ) {
            return res.status(400).json({
                message: 'Invalid game data'
            })
        }

        const result = db.addGame(
            name,
            gamePath,
            req.user.clientId,
            metadata
        )

        if (result === 'invalid') {
            return res.status(400).json({
                message: 'Invalid game name or path'
            })
        }

        if (result === 'duplicate') {
            return res.status(409).json({
                message: 'Game already exists'
            })
        }

        if (result === 'limit') {
            return res.status(409).json({
                message: 'Game limit reached'
            })
        }

        res.status(201).json({
            message: 'Game added successfully'
        })
    })

    router.delete('/:id', authenticate, requireAdmin, (req, res) => {
        const gameId = Number(req.params.id)

        if (!Number.isInteger(gameId) || gameId <= 0) {
            return res.status(400).json({
                message: 'Invalid game ID'
            })
        }

        const result = db.deleteGame(gameId, req.user.clientId)

        if (!result) {
            return res.status(404).json({
                message: 'Game not found'
            })
        }

        res.json({
            message: 'Game deleted successfully'
        })
    })

    return router
}

module.exports = { createGamesRouter }

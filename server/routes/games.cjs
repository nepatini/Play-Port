const express = require('express')
const { createAuthenticate } = require('../middleware/authenticate.cjs')

function createGamesRouter(db) {
    const router = express.Router()
    router.use(createAuthenticate(db))

    router.get('/', (req, res) => {
        res.json(db.getGames(req.user.clientId))
    })

    router.param('id', (req, res, next, id) => {
        const gameId = Number(id)
        if (!Number.isSafeInteger(gameId) || gameId <= 0) {
            return res.status(400).json({ message: 'Invalid game ID' })
        }
        req.gameId = gameId
        next()
    })

    router.get('/:id', (req, res) => {
        const game = db.getGame(req.gameId, req.user.clientId)
        return game ? res.json(game) : res.status(404).json({ message: 'Game not found' })
    })

    router.post('/', (req, res) => {
        const {
            name,
            gamePath,
            platform,
            appId,
            launchTarget,
            launchType,
            refreshPlatform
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
            invalidMetadata || (refreshPlatform !== undefined && typeof refreshPlatform !== 'boolean')
        ) {
            return res.status(400).json({
                message: 'Invalid game data'
            })
        }

        const result = db.addGame(
            name,
            gamePath,
            req.user.clientId,
            metadata,
            refreshPlatform === true
        )

        if (result === 'invalid') {
            return res.status(400).json({
                message: 'Invalid game name or path'
            })
        }

        if (result === 'refreshed') {
            return res.json({ message: 'Game metadata updated' })
        }

        if (result === 'duplicate') {
            return res.status(409).json({
                code: 'duplicate',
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

    router.delete('/:id', (req, res) => {
        const result = db.deleteGame(req.gameId, req.user.clientId)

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

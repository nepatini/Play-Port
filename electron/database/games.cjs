const path = require('path')
const {
    hasKnownPlatform,
    isDuplicateGame,
    isValidGamePath,
    normalizeGamePath
} = require('../gameUtils.cjs')
const { isValidEpicLaunchTarget } = require('../launchers/protocols.cjs')

const launchTypes = new Set([
    'steam',
    'epic',
    'platform',
    'minecraft-launcher',
    'executable'
])

function getLaunchMetadata(gamePath, metadata) {
    const platform = metadata.platform?.trim() || 'Manual'
    const appId = metadata.appId?.trim() || null
    const normalizedPlatform = platform.toLowerCase()
    const steamLaunch = normalizedPlatform === 'steam' &&
        /^\d+$/.test(appId || '')
    const epicLaunch = normalizedPlatform === 'epic games' &&
        isValidEpicLaunchTarget(metadata.launchTarget)
    const launcherPlatform = [
        'riot games',
        'rockstar games',
        'ubisoft connect',
        'ea app',
        'battle.net'
    ].includes(normalizedPlatform)
    const launchType = metadata.launchType?.trim() ||
        (steamLaunch
            ? 'steam'
            : epicLaunch
                ? 'epic'
                : normalizedPlatform === 'minecraft launcher'
                    ? 'minecraft-launcher'
                    : launcherPlatform
                        ? 'platform'
                        : 'executable')
    const launchTarget = metadata.launchTarget?.trim() ||
        (steamLaunch ? appId : gamePath)

    return {
        platform,
        appId,
        launchTarget,
        launchType,
        isValid: launchTypes.has(launchType) &&
            (launchType !== 'steam' || steamLaunch) &&
            (launchType !== 'epic' ||
                isValidEpicLaunchTarget(launchTarget)) &&
            (launchType !== 'minecraft-launcher' ||
                path.win32.basename(gamePath).toLowerCase() ===
                    'minecraftlauncher.exe')
    }
}

function createGameStore(db, options, getClient) {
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

    function refreshDuplicate(duplicate, candidate, clientId, refreshPlatform) {
        const samePath = normalizeGamePath(duplicate.gamePath) ===
            normalizeGamePath(candidate.gamePath)
        const existingPlatform = duplicate.platform?.toLowerCase() || ''
        const candidatePlatform = candidate.platform.toLowerCase()
        const samePlatformId = existingPlatform === candidatePlatform &&
            duplicate.appId &&
            candidate.appId &&
            duplicate.appId.toLowerCase() === candidate.appId.toLowerCase()
        const conflictingAppIds = existingPlatform === candidatePlatform &&
            duplicate.appId &&
            candidate.appId &&
            duplicate.appId.toLowerCase() !== candidate.appId.toLowerCase()
        const correctPlatform = refreshPlatform && samePath
        const canRefreshMetadata = hasKnownPlatform(candidatePlatform) &&
            (correctPlatform || ((!hasKnownPlatform(existingPlatform) ||
                existingPlatform === candidatePlatform) && !conflictingAppIds))

        if (!samePath && !samePlatformId) {
            return
        }

        const appId = canRefreshMetadata
            ? candidate.appId || (existingPlatform === candidatePlatform ? duplicate.appId : null)
            : duplicate.appId
        const platform = canRefreshMetadata ? candidate.platform : duplicate.platform
        const launchTarget = canRefreshMetadata ? candidate.launchTarget : duplicate.launchTarget
        const launchType = canRefreshMetadata ? candidate.launchType : duplicate.launchType
        const changed = duplicate.name !== candidate.name || !samePath ||
            duplicate.platform !== platform || duplicate.appId !== appId ||
            duplicate.launchTarget !== launchTarget || duplicate.launchType !== launchType
        if (!changed) {
            return false
        }

        db.prepare(`
            UPDATE games
            SET name = ?, gamePath = ?, platform = ?, appId = ?,
                launchTarget = ?, launchType = ?
            WHERE id = ? AND clientId = ?
        `).run(
            candidate.name,
            candidate.gamePath,
            platform,
            appId,
            launchTarget,
            launchType,
            duplicate.id,
            clientId
        )
        return true
    }

    const addGameTransaction = db.transaction((name, gamePath, clientId, metadata, refreshPlatform) => {
        if (
            typeof name !== 'string' ||
            typeof gamePath !== 'string' ||
            !metadata ||
            typeof metadata !== 'object'
        ) {
            return 'invalid'
        }

        name = name.trim()
        gamePath = gamePath.trim()

        if (
            name === '' ||
            !isValidGamePath(gamePath, options)
        ) {
            return 'invalid'
        }

        const metadataFields = [
            'platform',
            'appId',
            'launchTarget',
            'launchType'
        ]
        const hasInvalidMetadata = metadataFields.some(field =>
            metadata[field] !== undefined &&
            metadata[field] !== null &&
            typeof metadata[field] !== 'string'
        )

        if (hasInvalidMetadata) {
            return 'invalid'
        }

        const launchMetadata = getLaunchMetadata(gamePath, metadata)

        if (!launchMetadata.isValid) {
            return 'invalid'
        }

        const candidate = {
            name,
            gamePath,
            ...launchMetadata
        }
        const games = getGames(clientId)
        const duplicate = games.find(game => isDuplicateGame(game, candidate)) ||
            (refreshPlatform && hasKnownPlatform(candidate.platform.toLowerCase()) &&
                games.find(game => normalizeGamePath(game.gamePath) === normalizeGamePath(candidate.gamePath)))

        if (duplicate) {
            const changed = refreshDuplicate(duplicate, candidate, clientId, refreshPlatform)
            return refreshPlatform && changed ? 'refreshed' : 'duplicate'
        }

        const client = getClient(clientId)

        if (client && games.length >= client.maxGames) {
            return 'limit'
        }

        db.prepare(`
            INSERT INTO games (
                name, gamePath, clientId, platform, appId, launchTarget, launchType
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            name,
            gamePath,
            clientId,
            launchMetadata.platform,
            launchMetadata.appId,
            launchMetadata.launchTarget,
            launchMetadata.launchType
        )

        return 'success'
    })

    function addGame(name, gamePath, clientId, metadata = {}, refreshPlatform = false) {
        return addGameTransaction.immediate(name, gamePath, clientId, metadata, refreshPlatform)
    }

    function deleteGame(gameId, clientId) {
        const result = db.prepare(
            'DELETE FROM games WHERE id = ? AND clientId = ?'
        ).run(gameId, clientId)

        return result.changes > 0
    }

    return { getGames, getGame, addGame, deleteGame }
}

module.exports = { createGameStore }

import type { Game, ScannedGame } from './types/game'

function normalizePath(gamePath: string) {
    return gamePath.replace(/\//g, '\\').toLowerCase()
}

function isKnownPlatform(platform: string | null) {
    const normalizedPlatform = platform?.toLowerCase()

    return Boolean(normalizedPlatform) &&
        normalizedPlatform !== 'manual' &&
        normalizedPlatform !== 'unknown'
}

export function isAlreadyAdded(games: Game[], candidate: ScannedGame) {
    return games.some(game => {
        const sameKnownPlatform = isKnownPlatform(game.platform) &&
            isKnownPlatform(candidate.platform) &&
            game.platform?.toLowerCase() === candidate.platform.toLowerCase()
        const differentKnownPlatforms = isKnownPlatform(game.platform) &&
            isKnownPlatform(candidate.platform) &&
            game.platform?.toLowerCase() !== candidate.platform.toLowerCase()

        if (normalizePath(game.gamePath) === normalizePath(candidate.gamePath)) {
            return true
        }

        if (differentKnownPlatforms) {
            return false
        }

        if (sameKnownPlatform && game.appId && candidate.appId) {
            return game.appId.toLowerCase() === candidate.appId.toLowerCase()
        }

        return game.name.toLowerCase() === candidate.name.toLowerCase()
    })
}

export function needsMetadataRefresh(existing: Game, candidate: ScannedGame) {
    const existingPlatform = existing.platform?.toLowerCase() || ''
    const candidatePlatform = candidate.platform.toLowerCase()

    if (!isKnownPlatform(candidate.platform)) {
        return false
    }

    if (!isKnownPlatform(existing.platform)) {
        return normalizePath(existing.gamePath) ===
            normalizePath(candidate.gamePath)
    }

    if (existingPlatform !== candidatePlatform) {
        return normalizePath(existing.gamePath) === normalizePath(candidate.gamePath)
    }

    const sameAppId = Boolean(existing.appId && candidate.appId) &&
        existing.appId?.toLowerCase() === candidate.appId?.toLowerCase()
    const samePath = normalizePath(existing.gamePath) ===
        normalizePath(candidate.gamePath)
    if (!samePath && !sameAppId) {
        return false
    }

    return !samePath ||
        existing.appId !== candidate.appId ||
        existing.launchTarget !== candidate.launchTarget ||
        existing.launchType !== candidate.launchType
}

export function getExistingGame(games: Game[], candidate: ScannedGame) {
    return games.find(game => game.platform?.toLowerCase() === candidate.platform.toLowerCase() &&
        isAlreadyAdded([game], candidate)) || games.find(game => isAlreadyAdded([game], candidate))
}

export function getScannedGameKey(game: ScannedGame) {
    return [
        game.platform.toLowerCase(),
        game.appId || '',
        normalizePath(game.gamePath)
    ].join('|')
}

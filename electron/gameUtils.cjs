const fs = require('fs')
const path = require('path')

function normalizeGamePath(gamePath) {
    return path.win32
        .normalize(String(gamePath).replace(/\//g, '\\'))
        .toLowerCase()
}

function normalizePlatform(platform) {
    return typeof platform === 'string'
        ? platform.trim().toLowerCase()
        : ''
}

function hasKnownPlatform(platform) {
    return platform !== '' &&
        platform !== 'manual' &&
        platform !== 'unknown'
}

function isValidGamePath(gamePath, options = {}) {
    if (typeof options.validatePath === 'function') {
        return options.validatePath(gamePath)
    }

    if (
        typeof gamePath !== 'string' ||
        path.win32.extname(gamePath).toLowerCase() !== '.exe'
    ) {
        return false
    }

    return options.validateLocalPath === false || fs.existsSync(gamePath)
}

function isDuplicateGame(existing, candidate) {
    const existingPlatform = normalizePlatform(existing.platform)
    const candidatePlatform = normalizePlatform(candidate.platform)
    const existingHasPlatform = hasKnownPlatform(existingPlatform)
    const candidateHasPlatform = hasKnownPlatform(candidatePlatform)
    const differentPlatforms = existingHasPlatform &&
        candidateHasPlatform &&
        existingPlatform !== candidatePlatform

    if (
        normalizeGamePath(existing.gamePath) ===
        normalizeGamePath(candidate.gamePath)
    ) {
        return !differentPlatforms
    }

    if (differentPlatforms) {
        return false
    }

    if (
        existingPlatform &&
        candidatePlatform &&
        existingPlatform === candidatePlatform &&
        existing.appId &&
        candidate.appId
    ) {
        return String(existing.appId).toLowerCase() ===
            String(candidate.appId).toLowerCase()
    }

    return existing.name.trim().toLowerCase() ===
        candidate.name.trim().toLowerCase()
}

module.exports = {
    normalizeGamePath,
    hasKnownPlatform,
    isValidGamePath,
    isDuplicateGame
}

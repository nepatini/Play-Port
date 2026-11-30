const steamScanner = require('./scanners/steam.cjs')
const epicScanner = require('./scanners/epic.cjs')
const riotScanner = require('./scanners/riot.cjs')
const ubisoftScanner = require('./scanners/ubisoft.cjs')
const eaScanner = require('./scanners/ea.cjs')
const battleNetScanner = require('./scanners/battleNet.cjs')
const gogScanner = require('./scanners/gog.cjs')
const rockstarScanner = require('./scanners/rockstar.cjs')
const minecraftScanner = require('./scanners/minecraft.cjs')
const folderScanner = require('./scanners/folderScanner.cjs')
const registryScanner = require('./registry.cjs')
const { mergeGames } = require('./scanners/utils.cjs')

const platformScanners = [
    { name: 'Steam', module: steamScanner },
    { name: 'Epic Games', module: epicScanner },
    { name: 'Riot Games', module: riotScanner },
    { name: 'Ubisoft Connect', module: ubisoftScanner },
    { name: 'EA App', module: eaScanner },
    { name: 'Battle.net', module: battleNetScanner },
    { name: 'GOG', module: gogScanner },
    { name: 'Rockstar Games', module: rockstarScanner },
    { name: 'Minecraft Launcher', module: minecraftScanner }
]

function createAbortError() {
    const error = new Error('Scan cancelled')
    error.name = 'AbortError'
    return error
}

async function scanSafely(scanner, args = []) {
    try {
        return await scanner.module.scan(...args)
    } catch (error) {
        if (error.name === 'AbortError') {
            throw error
        }

        console.error(`${scanner.name} scan failed:`, error)
        return []
    }
}

async function getConfiguredLibraries(signal) {
    const libraries = await Promise.all(platformScanners.map(async scanner => {
        if (typeof scanner.module.getLibraryFolders !== 'function') {
            return []
        }

        try {
            const folders = await scanner.module.getLibraryFolders()
            return folders.map(folder => ({
                platform: scanner.name,
                path: folder
            }))
        } catch (error) {
            if (error.name === 'AbortError') {
                throw error
            }

            console.error(`${scanner.name} library lookup failed:`, error)
            return []
        }
    }))

    if (signal && signal.aborted) {
        throw createAbortError()
    }

    return libraries.flat()
}

async function scanQuickSources(signal) {
    const quickScanners = [
        ...platformScanners,
        { name: 'Windows Registry', module: registryScanner }
    ]
    const scanResults = await Promise.all(
        quickScanners.map(scanner => scanSafely(scanner, [{ signal }]))
    )
    const quickResults = mergeGames(...scanResults)

    if (signal?.aborted) {
        throw createAbortError()
    }

    return quickResults
}

async function scanGames(mode = 'quick', options = {}) {
    if (mode !== 'quick' && mode !== 'full') {
        throw new Error(`Unknown scan mode "${mode}"`)
    }

    const signal = options.signal
    const quickResults = await scanQuickSources(signal)

    if (mode === 'quick') {
        return quickResults
    }

    const configuredLibraries = await getConfiguredLibraries(signal)
    const detectedLibraries = await scanSafely(
        { name: 'Folder scanner', module: folderScanner },
        [{ signal, configuredLibraries, drives: options.drives }]
    )
    options.onLibraries?.(detectedLibraries)
    return mergeGames(
        quickResults,
        ...await scanPlatformLibraries(detectedLibraries, signal)
    )
}

async function scanGamesForLaunch(verifiedLibraries, signal) {
    const quickResults = await scanQuickSources(signal)
    return mergeGames(
        quickResults,
        ...await scanPlatformLibraries(verifiedLibraries, signal)
    )
}

function scanPlatformLibraries(libraries, signal) {
    return Promise.all(platformScanners.map(scanner => {
        const libraryFolders = libraries
            .filter(library => library.platform === scanner.name)
            .map(library => library.path)

        if (libraryFolders.length === 0) {
            return []
        }

        return scanSafely(scanner, [{
            libraryFolders,
            signal
        }])
    }))
}

module.exports = {
    scanGames,
    scanGamesForLaunch,
    scanSteam: steamScanner.scan,
    scanEpic: epicScanner.scan,
    scanRiot: riotScanner.scan,
    scanRockstar: rockstarScanner.scan,
    scanMinecraft: minecraftScanner.scan,
    getSteamLibraries: steamScanner.getSteamLibraries
}

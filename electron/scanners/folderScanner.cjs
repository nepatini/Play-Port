const fs = require('fs')
const path = require('path')
const { getLocalDrives } = require('../drives.cjs')

const skippedDirectories = new Set([
    '$recycle.bin',
    'system volume information',
    'windows',
    'windowsapps',
    'windows.old',
    'recovery',
    'system32',
    'syswow64',
    'winsxs',
    'driverstore',
    'node_modules',
    '.git',
    '.egstore'
])

const recognizedPlatforms = new Set([
    'Steam',
    'Epic Games',
    'Riot Games',
    'Ubisoft Connect',
    'EA App',
    'Battle.net',
    'GOG',
    'Rockstar Games',
    'Minecraft Launcher'
])

function createAbortError() {
    const error = new Error('Full Scan cancelled')
    error.name = 'AbortError'
    return error
}

function throwIfAborted(signal) {
    if (signal && signal.aborted) {
        throw createAbortError()
    }
}

function normalizePathKey(folderPath) {
    return path.resolve(folderPath).replace(/[\\/]+$/, '').toLowerCase()
}

async function readDirectory(folderPath) {
    try {
        return await fs.promises.readdir(folderPath, { withFileTypes: true })
    } catch (error) {
        if (!['EACCES', 'EPERM', 'ENOENT', 'EBUSY'].includes(error.code)) {
            console.warn(`Could not inspect library folder "${folderPath}":`, error)
        }
        return []
    }
}

function hasFile(entries, pattern) {
    return entries.some(entry => entry.isFile() && pattern.test(entry.name))
}

function hasDirectory(entries, name) {
    return entries.some(entry =>
        entry.isDirectory() && entry.name.toLowerCase() === name.toLowerCase()
    )
}

async function hasSteamLibraryInfo(folderPath, entries) {
    if (
        entries.some(entry =>
            entry.isFile() &&
            (/^libraryfolders\.vdf$/i.test(entry.name) ||
                /^appmanifest_\d+\.acf$/i.test(entry.name))
        )
    ) {
        return true
    }

    return hasDirectory(entries, 'common') &&
        await fs.promises.access(path.join(folderPath, 'libraryfolders.vdf'))
            .then(() => true, () => false)
}

async function detectLibraries(folderPath, entries) {
    const libraries = []
    const folderName = path.basename(folderPath).toLowerCase()
    const folders = entries.filter(entry => entry.isDirectory())

    if (folderName === 'steamapps') {
        if (await hasSteamLibraryInfo(folderPath, entries)) {
            libraries.push({ platform: 'Steam', path: folderPath })
        }
    } else {
        const steamAppsEntry = folders.find(entry =>
            entry.name.toLowerCase() === 'steamapps'
        )
        if (steamAppsEntry) {
            const steamAppsPath = path.join(folderPath, steamAppsEntry.name)
            const steamAppsEntries = await readDirectory(steamAppsPath)
            if (await hasSteamLibraryInfo(steamAppsPath, steamAppsEntries)) {
                libraries.push({ platform: 'Steam', path: steamAppsPath })
            }
        }
    }

    if (
        folderName === '.egstore' ||
        hasDirectory(entries, '.egstore')
    ) {
        libraries.push({
            platform: 'Epic Games',
            path: folderName === '.egstore' ? path.dirname(folderPath) : folderPath
        })
    }

    if (
        hasFile(entries, /^LeagueClient\.exe$/i) ||
        (hasDirectory(entries, 'live') &&
            await fs.promises.access(path.join(folderPath, 'live', 'VALORANT.exe'))
                .then(() => true, () => false))
    ) {
        libraries.push({ platform: 'Riot Games', path: folderPath })
    }

    if (
        hasFile(entries, /^(UbisoftConnect|upc)\.exe$/i) ||
        (hasDirectory(entries, 'cache') &&
            /ubisoft/i.test(folderPath))
    ) {
        libraries.push({ platform: 'Ubisoft Connect', path: folderPath })
    }

    const installerDirectory = folders.find(entry =>
        entry.name.toLowerCase() === '__installer'
    )
    if (installerDirectory) {
        const installerEntries = await readDirectory(
            path.join(folderPath, installerDirectory.name)
        )
        if (hasFile(installerEntries, /^installerdata\.xml$/i)) {
            libraries.push({ platform: 'EA App', path: folderPath })
        }
    }

    if (
        hasFile(entries, /^\.build\.info$/i) &&
        hasDirectory(entries, 'Data')
    ) {
        libraries.push({ platform: 'Battle.net', path: folderPath })
    }

    if (hasFile(entries, /^goggame-\d+\.info$/i)) {
        libraries.push({ platform: 'GOG', path: folderPath })
    }

    if (
        /rockstar games/i.test(folderPath) &&
        hasFile(entries, /^(?:PlayGTAV|GTA5(?:_Enhanced)?|RDR2)\.exe$/i)
    ) {
        libraries.push({ platform: 'Rockstar Games', path: folderPath })
    }

    return libraries
}

async function scanDirectories(drives, signal) {
    const libraries = new Map()
    let visitedEntries = 0

    throwIfAborted(signal)

    for (const drive of drives) {
        const pendingDirectories = [drive]

        while (pendingDirectories.length > 0) {
            throwIfAborted(signal)

            const folderPath = pendingDirectories.pop()
            const entries = await readDirectory(folderPath)
            if (entries.length === 0) {
                continue
            }

            const detectedLibraries = await detectLibraries(folderPath, entries)
            for (const library of detectedLibraries) {
                const key = `${library.platform}:${normalizePathKey(library.path)}`
                libraries.set(key, library)
            }

            const isSteamApps = path.basename(folderPath)
                .toLowerCase() === 'steamapps'
            const hasEpicMarker = hasDirectory(entries, '.egstore')

            if (isSteamApps || hasEpicMarker) {
                continue
            }

            for (const entry of entries) {
                visitedEntries += 1

                if (
                    !entry.isDirectory() ||
                    entry.isSymbolicLink() ||
                    skippedDirectories.has(entry.name.toLowerCase())
                ) {
                    continue
                }

                pendingDirectories.push(path.join(folderPath, entry.name))

                if (visitedEntries % 500 === 0) {
                    await new Promise(resolve => setImmediate(resolve))
                    throwIfAborted(signal)
                }
            }
        }
    }

    return [...libraries.values()]
}

async function scan(options = {}) {
    const drives = options.drives || await getLocalDrives()
    const libraries = new Map(
        (await scanDirectories(drives, options.signal)).map(library => [
            `${library.platform}:${normalizePathKey(library.path)}`,
            library
        ])
    )

    for (const library of options.configuredLibraries || []) {
        throwIfAborted(options.signal)

        if (
            !library ||
            !recognizedPlatforms.has(library.platform) ||
            !library.path
        ) {
            continue
        }

        try {
            if (!(await fs.promises.stat(library.path)).isDirectory()) {
                continue
            }
        } catch (error) {
            if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
                console.warn(`Could not verify configured folder "${library.path}":`, error)
            }
            continue
        }

        const key = `${library.platform}:${normalizePathKey(library.path)}`
        libraries.set(key, library)
    }

    return [...libraries.values()]
}

module.exports = {
    scan,
    scanDirectories,
    detectLibraries
}

const fs = require('fs')
const path = require('path')
const { getDrives, getLocalDrives } = require('../drives.cjs')
const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGame,
    findExecutableAsync,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const steamRegistryKeys = [
    'HKCU\\SOFTWARE\\Valve\\Steam',
    'HKLM\\SOFTWARE\\Valve\\Steam',
    'HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam'
]

function getSteamFolders(drives, installedSteamPaths, additionalLibraries) {
    const steamFolders = []

    for (const drive of drives) {
        steamFolders.push(
            path.join(drive, 'Program Files (x86)', 'Steam'),
            path.join(drive, 'Program Files', 'Steam'),
            path.join(drive, 'Steam'),
            path.join(drive, 'SteamLibrary'),
            path.join(drive, 'Games', 'Steam'),
            path.join(drive, 'Games', 'SteamLibrary')
        )
    }

    steamFolders.push(...installedSteamPaths)

    return [...new Set([
        ...steamFolders,
        ...additionalLibraries.map(library =>
            path.basename(library).toLowerCase() === 'steamapps'
                ? path.dirname(library)
                : library
        )
    ])]
}

function addSteamApps(steamApps, libraries) {
    if (fs.existsSync(steamApps)) {
        libraries.add(steamApps)
    }

    const libraryFile = path.join(steamApps, 'libraryfolders.vdf')
    if (!fs.existsSync(libraryFile)) {
        return
    }

    const content = fs.readFileSync(libraryFile, 'utf8')
    const libraryPaths = content.matchAll(/"path"\s+"([^"]+)"/g)

    for (const match of libraryPaths) {
        const libraryPath = match[1].replace(/\\\\/g, '\\')
        const librarySteamApps = path.join(libraryPath, 'steamapps')

        if (fs.existsSync(librarySteamApps)) {
            libraries.add(librarySteamApps)
        }
    }
}

function getSteamLibraries(
    drives = getDrives(),
    installedSteamPaths = [],
    additionalLibraries = []
) {
    const libraries = new Set()

    for (const steamFolder of getSteamFolders(
        drives,
        installedSteamPaths,
        additionalLibraries
    )) {
        addSteamApps(path.join(steamFolder, 'steamapps'), libraries)
    }

    return [...libraries]
}

async function getSteamLibrariesAsync(
    drives,
    installedSteamPaths = [],
    additionalLibraries = []
) {
    const libraries = new Set()

    for (const steamFolder of getSteamFolders(
        drives,
        installedSteamPaths,
        additionalLibraries
    )) {
        const steamApps = path.join(steamFolder, 'steamapps')

        try {
            if ((await fs.promises.stat(steamApps)).isDirectory()) {
                libraries.add(steamApps)
            }
        } catch {
            continue
        }

        try {
            const content = await fs.promises.readFile(
                path.join(steamApps, 'libraryfolders.vdf'),
                'utf8'
            )
            const libraryPaths = content.matchAll(/"path"\s+"([^"]+)"/g)

            for (const match of libraryPaths) {
                const librarySteamApps = path.join(
                    match[1].replace(/\\\\/g, '\\'),
                    'steamapps'
                )
                try {
                    if ((await fs.promises.stat(librarySteamApps)).isDirectory()) {
                        libraries.add(librarySteamApps)
                    }
                } catch {
                    continue
                }
            }
        } catch (error) {
            if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
                console.warn(`Could not read Steam library folders in "${steamApps}":`, error)
            }
        }
    }

    return [...libraries]
}

async function getLibraryFolders() {
    const registryEntries = await readRegistryEntries(steamRegistryKeys)
    const installedSteamPaths = getRegistryInstallDirectories(
        registryEntries,
        ['SteamPath', 'InstallPath']
    )

    return getSteamLibrariesAsync(
        await getLocalDrives(),
        installedSteamPaths
    )
}

async function scan(options = {}) {
    const games = []
    const signal = options.signal
    throwIfAborted(signal)

    const registryEntries = await readRegistryEntries(steamRegistryKeys)
    const installedSteamPaths = getRegistryInstallDirectories(
        registryEntries,
        ['SteamPath', 'InstallPath']
    )

    for (const steamApps of await getSteamLibrariesAsync(
        await getLocalDrives(),
        installedSteamPaths,
        options.libraryFolders || []
    )) {
        throwIfAborted(signal)
        const manifests = await fs.promises.readdir(steamApps)

        for (const manifest of manifests) {
            throwIfAborted(signal)
            if (
                !manifest.startsWith('appmanifest_') ||
                !manifest.endsWith('.acf')
            ) {
                continue
            }

            let content

            try {
                content = await fs.promises.readFile(
                    path.join(steamApps, manifest),
                    'utf8'
                )
            } catch (error) {
                console.warn(`Could not read Steam manifest "${manifest}":`, error)
                continue
            }

            const name = content.match(/"name"\s+"([^"]+)"/)
            const installDirectory = content.match(
                /"installdir"\s+"([^"]+)"/
            )
            const appId = content.match(/"appid"\s+"([^"]+)"/)

            if (!name || !installDirectory || !appId ||
                !/^[1-9]\d{0,9}$/.test(appId[1]) ||
                manifest !== 'appmanifest_' + appId[1] + '.acf' ||
                /[\\/:]/.test(installDirectory[1]) ||
                ['.', '..'].includes(installDirectory[1])) {
                continue
            }

            const gameFolder = path.join(
                steamApps,
                'common',
                installDirectory[1]
            )

            try {
                if (!(await fs.promises.stat(gameFolder)).isDirectory()) {
                    continue
                }
            } catch {
                continue
            }

            const gamePath = await findExecutableAsync(gameFolder, Infinity)

            if (gamePath) {
                games.push(
                    createGame(name[1], gamePath, 'Steam', appId[1])
                )
            }
        }
    }

    return games
}

module.exports = {
    scan,
    getSteamLibraries,
    getSteamLibrariesAsync,
    getLibraryFolders
}

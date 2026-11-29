const fs = require('fs')
const path = require('path')
const { normalizeGamePath, isDuplicateGame } = require('../gameUtils.cjs')
const {
    isExcludedGameRecord,
    isExcludedPath
} = require('./gameDetector.cjs')

const excludedExecutableNames = [
    /^(unins(?:tall)?|setup|install|update|updater|patch|repair|redist|vcredist|dxsetup|crash|reporter|helper|service)/i,
    /(?:^|[._\s-])(setup|installer|install|update|updater|patch|repair|redist|vcredist|dxsetup)(?:[._\s-]|$)/i,
    /(?:setup|installer|uninstaller|uninstall|updater|update|patch|repair|redist)\.exe$/i,
    /(?:easyanticheat|battleye|anticheat)/i,
    /(?:browser|helper|webview|webhelper|crashreporter|crashhandler|overlay|updater|installer|uninstaller)\.exe$/i,
    /^(?:copilotapp|overwolfbrowser|overwolfhelper|socialclubhelper)\.exe$/i,
    /^(steam|epicgameslauncher|ubisoftconnect|upc|eadesktop|eaapp|battle\.net|goggalaxy|riotclient|riotclientservices)\.exe$/i,
    /^(chrome|firefox|msedge|msedgewebview2|discord|spotify|teams|outlook|winword|excel|powerpnt|code|devenv|notepad\+\+|vlc|obs(?:32|64)?|java|python\d*|node|powershell|cmd|explorer|regedit)\.exe$/i
]

const excludedDirectoryNames = new Set([
    '$recycle.bin',
    'system volume information',
    'windows',
    'windowsapps',
    'windows.old',
    'recovery',
    'perflogs',
    '$winreagent',
    '$windows.~bt',
    'system32',
    'syswow64',
    'winsxs',
    'driverstore',
    'common files',
    'microsoft office',
    'windows kits',
    'visual studio',
    'microsoft sdk',
    'google',
    'mozilla',
    'adobe',
    'nvidia corporation',
    'amd',
    'intel',
    'realtek',
    'discord',
    'spotify',
    'zoom',
    'microsoft teams',
    'node_modules',
    '.git',
    'install',
    'installer',
    'installers',
    'uninstall',
    'uninstallers',
    'update',
    'updates',
    'patch',
    'patches',
    'update cache',
    'package cache'
])

const excludedDirectoryPatterns = [
    /^mysql(?: server)?(?: \d|$)/i,
    /^mariadb(?: \d|$)/i,
    /^postgres(?:ql)?(?: \d|$)/i,
    /^xampp$/i,
    /^microsoft office(?: \d|$)/i,
    /^office\d+$/i,
    /^(?:microsoft )?visual studio(?: \d|$)/i,
    /^windows kits$/i,
    /^windows sdk(?: \d|$)/i,
    /^git(?: for windows)?$/i,
    /^java(?: runtime| se| development kit| jre| jdk)?(?: \d|$)/i,
    /^python(?:\s*\d|$)/i,
    /^microsoft sql server(?: \d|$)/i
]

function createGame(name, gamePath, platform, appId = null, metadata = {}) {
    const steamLaunch = platform === 'Steam' &&
        /^\d+$/.test(String(appId || ''))
    const platformLauncher = [
        'Epic Games',
        'Riot Games',
        'Rockstar Games',
        'Ubisoft Connect',
        'EA App',
        'Battle.net'
    ].includes(platform)
    const launchType = steamLaunch
        ? 'steam'
        : metadata.launchType || (platformLauncher ? 'platform' : 'executable')

    return {
        name,
        gamePath,
        platform,
        appId,
        launchTarget: metadata.launchTarget ||
            (steamLaunch ? String(appId) : gamePath),
        launchType
    }
}

function isGameExecutable(filePath) {
    const fileName = path.basename(filePath)

    return fileName.toLowerCase().endsWith('.exe') &&
        !excludedExecutableNames.some(pattern => pattern.test(fileName)) &&
        !isExcludedPath(filePath)
}

function isExcludedDirectory(directoryName) {
    const normalizedName = directoryName.toLowerCase()

    return excludedDirectoryNames.has(normalizedName) ||
        excludedDirectoryPatterns.some(pattern => pattern.test(directoryName))
}

function findExecutable(folder, maxDepth = 5, depth = 0) {
    if (depth > maxDepth) {
        return null
    }

    let entries

    try {
        entries = fs.readdirSync(folder, { withFileTypes: true })
    } catch {
        return null
    }

    for (const entry of entries) {
        if (entry.isFile() && isGameExecutable(entry.name)) {
            return path.join(folder, entry.name)
        }
    }

    for (const entry of entries) {
        if (
            !entry.isDirectory() ||
            entry.isSymbolicLink() ||
            isExcludedDirectory(entry.name)
        ) {
            continue
        }

        const executable = findExecutable(
            path.join(folder, entry.name),
            maxDepth,
            depth + 1
        )

        if (executable) {
            return executable
        }
    }

    return null
}

async function findExecutableAsync(folder, maxDepth = 5, depth = 0) {
    if (depth > maxDepth) {
        return null
    }

    let entries

    try {
        entries = await fs.promises.readdir(folder, { withFileTypes: true })
    } catch {
        return null
    }

    for (const entry of entries) {
        if (entry.isFile() && isGameExecutable(entry.name)) {
            return path.join(folder, entry.name)
        }
    }

    for (const entry of entries) {
        if (
            !entry.isDirectory() ||
            entry.isSymbolicLink() ||
            isExcludedDirectory(entry.name)
        ) {
            continue
        }

        const executable = await findExecutableAsync(
            path.join(folder, entry.name),
            maxDepth,
            depth + 1
        )

        if (executable) {
            return executable
        }
    }

    return null
}

async function findExecutablesAsync(folder, maxDepth = 5, depth = 0) {
    if (depth > maxDepth) {
        return []
    }

    let entries

    try {
        entries = await fs.promises.readdir(folder, { withFileTypes: true })
    } catch {
        return []
    }

    const executables = entries
        .filter(entry => entry.isFile() && isGameExecutable(entry.name))
        .map(entry => path.join(folder, entry.name))

    for (const entry of entries) {
        if (
            !entry.isDirectory() ||
            entry.isSymbolicLink() ||
            isExcludedDirectory(entry.name)
        ) {
            continue
        }

        executables.push(...await findExecutablesAsync(
            path.join(folder, entry.name),
            maxDepth,
            depth + 1
        ))
    }

    return executables
}

function findMatchingLibraryFolder(name, libraryFolders) {
    const normalizedName = String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')

    if (!normalizedName) {
        return null
    }

    return libraryFolders.find(folder => {
        const folderName = path.basename(folder)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
        return folderName === normalizedName
    }) || null
}

function throwIfAborted(signal) {
    if (signal && signal.aborted) {
        const error = new Error('Scan cancelled')
        error.name = 'AbortError'
        throw error
    }
}

function getRegistryValue(entry, names) {
    const requestedNames = names.map(name => name.toLowerCase())
    const valueName = Object.keys(entry.values).find(name =>
        requestedNames.includes(name.toLowerCase())
    )

    return valueName ? entry.values[valueName] : ''
}

function getRegistryInstallDirectories(entries, valueNames) {
    return [...new Set(entries
        .map(entry => getRegistryValue(entry, valueNames))
        .filter(Boolean))]
}

async function getRegistryExecutable(value, installDirectory) {
    if (!value) {
        return null
    }

    const executableMatch = value.match(/"([^"]+\.exe)"|([^",]+\.exe)/i)
    if (!executableMatch) {
        return null
    }

    let executable = (executableMatch[1] || executableMatch[2]).trim()
    executable = executable.replace(
        /%([^%]+)%/g,
        (match, variable) => process.env[variable] || match
    )

    if (!path.isAbsolute(executable)) {
        if (!installDirectory) {
            return null
        }

        executable = path.join(installDirectory, executable)
    }

    if (!isGameExecutable(executable)) {
        return null
    }

    try {
        return (await fs.promises.stat(executable)).isFile()
            ? executable
            : null
    } catch {
        return null
    }
}

async function createGamesFromRegistryEntries(
    entries,
    platform,
    fields,
    libraryFolders = [],
    signal
) {
    const games = []

    for (const entry of entries) {
        throwIfAborted(signal)

        const installDirectory = getRegistryValue(
            entry,
            fields.installDirectory
        )
        const executableValue = getRegistryValue(
            entry,
            fields.executable
        )
        const name = getRegistryValue(entry, fields.name) ||
            (installDirectory
                ? path.basename(installDirectory)
                : path.basename(entry.key))
        const additionalInstallDirectory = findMatchingLibraryFolder(
            name,
            libraryFolders
        )
        const installDirectories = [...new Set([
            installDirectory,
            additionalInstallDirectory
        ].filter(Boolean))]
        let gamePath = await getRegistryExecutable(
            executableValue,
            installDirectory
        )

        if (!gamePath) {
            for (const directory of installDirectories) {
                gamePath = await getRegistryExecutable(executableValue, directory) ||
                    await findExecutableAsync(directory, 3)
                if (gamePath) {
                    break
                }
            }
        }

        if (!gamePath) {
            continue
        }

        const appId = getRegistryValue(entry, fields.appId) ||
            path.basename(entry.key)

        if (name) {
            games.push(createGame(name, gamePath, platform, appId || null))
        }
    }

    return games
}

function mergeGames(...gameGroups) {
    const games = []

    for (const game of gameGroups.flat()) {
        if (
            isExcludedGameRecord(game) ||
            games.some(existing => isDuplicateGame(existing, game))
        ) {
            continue
        }

        games.push(game)
    }

    return games
}

module.exports = {
    createGame,
    isGameExecutable,
    isExcludedDirectory,
    findExecutable,
    findExecutableAsync,
    findExecutablesAsync,
    findMatchingLibraryFolder,
    throwIfAborted,
    getRegistryInstallDirectories,
    getRegistryValue,
    getRegistryExecutable,
    createGamesFromRegistryEntries,
    normalizeGamePath,
    mergeGames
}

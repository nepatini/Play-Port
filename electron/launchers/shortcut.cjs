const fs = require('fs')
const path = require('path')

const launcherExecutables = {
    steam: ['steam.exe'],
    'epic games': ['epicgameslauncher.exe'],
    'rockstar games': ['launcher.exe'],
    'riot games': ['riotclientservices.exe'],
    'ubisoft connect': ['ubisoftconnect.exe', 'upc.exe'],
    'ea app': ['eadesktop.exe'],
    'battle.net': ['battle.net.exe']
}

const vendorPathMarkers = {
    steam: 'steam',
    'epic games': 'epic games',
    'rockstar games': 'rockstar',
    'riot games': 'riot games',
    'ubisoft connect': 'ubisoft',
    'ea app': 'electronic arts',
    'battle.net': 'battle.net'
}

function getShortcutDirectories(environment = process.env) {
    const directories = [
        environment.APPDATA &&
            path.join(environment.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
        environment.ProgramData &&
            path.join(environment.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
        environment.USERPROFILE &&
            path.join(environment.USERPROFILE, 'Desktop'),
        environment.PUBLIC &&
            path.join(environment.PUBLIC, 'Desktop')
    ]

    return directories.filter(Boolean)
}

function normalizeShortcutName(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function shortcutMatchesGame(shortcutName, game) {
    const shortcut = normalizeShortcutName(shortcutName)
    const gameName = normalizeShortcutName(game.name)
    const appId = normalizeShortcutName(game.appId)

    if (!shortcut) {
        return false
    }

    const acceptedNames = [
        gameName,
        `play${gameName}`,
        `launch${gameName}`,
        appId,
        `play${appId}`,
        `launch${appId}`
    ].filter(Boolean)

    if (acceptedNames.includes(shortcut)) {
        return true
    }

    return gameName.startsWith('grandtheftautov') &&
        shortcut.startsWith('grandtheftautov')
}

function isVendorLauncherTarget(platform, target) {
    if (
        typeof target !== 'string' ||
        !/^[a-z]:[\\/].+\.exe$/i.test(target)
    ) {
        return false
    }

    const expectedNames = launcherExecutables[platform]
    if (!expectedNames) {
        return false
    }

    const normalizedPath = target.replace(/\//g, '\\').toLowerCase()
    const executableName = path.win32.basename(normalizedPath)

    return expectedNames.includes(executableName) &&
        normalizedPath.includes(vendorPathMarkers[platform])
}

async function findGameShortcut(game, platform, options = {}) {
    const directories = options.shortcutDirectories ||
        getShortcutDirectories(options.environment)
    const readDirectory = options.readDirectory ||
        (folder => fs.promises.readdir(folder, { withFileTypes: true }))
    const readShortcutLink = options.readShortcutLink
    const fileExists = options.fileExists || (target => {
        try {
            return fs.statSync(target).isFile()
        } catch {
            return false
        }
    })
    const pendingDirectories = directories.map(directory => ({
        path: directory,
        depth: 0
    }))

    while (pendingDirectories.length > 0) {
        const current = pendingDirectories.pop()
        let entries

        try {
            entries = await readDirectory(current.path)
        } catch {
            continue
        }

        for (const entry of entries) {
            const entryPath = path.join(current.path, entry.name)

            if (
                entry.isDirectory() &&
                !entry.isSymbolicLink() &&
                current.depth < 4
            ) {
                pendingDirectories.push({
                    path: entryPath,
                    depth: current.depth + 1
                })
                continue
            }

            if (
                !entry.isFile() ||
                path.extname(entry.name).toLowerCase() !== '.lnk' ||
                !shortcutMatchesGame(path.basename(entry.name, '.lnk'), game)
            ) {
                continue
            }

            let shortcut
            try {
                shortcut = readShortcutLink(entryPath)
            } catch {
                continue
            }

            if (
                isVendorLauncherTarget(platform, shortcut?.target) &&
                fileExists(shortcut.target)
            ) {
                return entryPath
            }
        }
    }

    return null
}

async function openGameShortcut(game, platform, dependencies) {
    let shell

    try {
        shell = dependencies.shell || require('electron').shell
    } catch {
        return 'launcher-not-found'
    }

    const shortcutPath = await findGameShortcut(game, platform, {
        shortcutDirectories: dependencies.shortcutDirectories,
        environment: dependencies.environment,
        readDirectory: dependencies.readDirectory,
        fileExists: dependencies.fileExists || (target => {
            try {
                return fs.statSync(target).isFile()
            } catch {
                return false
            }
        }),
        readShortcutLink: dependencies.readShortcutLink ||
            (target => shell.readShortcutLink(target))
    })

    if (!shortcutPath) {
        return 'launcher-not-found'
    }

    try {
        const openPath = dependencies.openPath ||
            (target => shell.openPath(target))
        const error = await openPath(shortcutPath)
        return error ? 'error' : 'success'
    } catch {
        return 'error'
    }
}

module.exports = {
    findGameShortcut,
    isVendorLauncherTarget,
    openGameShortcut
}

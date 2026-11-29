const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const {
    isAllowedProtocol,
    isValidEpicLaunchTarget
} = require('./launchers/protocols.cjs')
const {
    findGameShortcut,
    isVendorLauncherTarget,
    openGameShortcut
} = require('./launchers/shortcut.cjs')

function getLaunchAction(game) {
    const platform = String(game.platform || '').trim().toLowerCase()

    if (platform === 'steam') {
        if (
            game.launchType === 'steam' &&
            /^\d+$/.test(String(game.appId || ''))
        ) {
            return {
                type: 'protocol',
                target: `steam://rungameid/${game.appId}`
            }
        }

        return { type: 'shortcut', platform }
    }

    if (platform === 'epic games') {
        if (game.launchType === 'epic') {
            return isValidEpicLaunchTarget(game.launchTarget)
                ? { type: 'protocol', target: game.launchTarget }
                : { type: 'invalid' }
        }

        return { type: 'shortcut', platform }
    }

    if (platform === 'minecraft launcher') {
        if (
            game.launchType === 'minecraft-launcher' &&
            path.win32.basename(game.launchTarget || '').toLowerCase() ===
                'minecraftlauncher.exe'
        ) {
            return {
                type: 'minecraft-launcher',
                target: game.launchTarget
            }
        }

        return { type: 'shortcut', platform }
    }

    if ([
        'riot games',
        'rockstar games',
        'ubisoft connect',
        'ea app',
        'battle.net'
    ].includes(platform)) {
        return { type: 'shortcut', platform }
    }

    return {
        type: 'executable',
        target: game.gamePath
    }
}

function isExistingExecutable(gamePath, fileExists) {
    if (
        typeof gamePath !== 'string' ||
        !/^[a-z]:[\\/]/i.test(gamePath) ||
        path.win32.extname(gamePath).toLowerCase() !== '.exe'
    ) {
        return false
    }

    const systemDirectory = process.env.WINDIR || process.env.SystemRoot

    if (systemDirectory) {
        const relativePath = path.win32.relative(
            path.win32.normalize(systemDirectory),
            path.win32.normalize(gamePath)
        )

        if (
            relativePath === '' ||
            (!path.win32.isAbsolute(relativePath) &&
                relativePath !== '..' &&
                !relativePath.startsWith(`..${path.win32.sep}`))
        ) {
            return false
        }
    }

    return fileExists(gamePath)
}

function spawnExecutable(gamePath, spawnProcess) {
    return new Promise(resolve => {
        let gameProcess

        try {
            gameProcess = spawnProcess(gamePath, [], {
                cwd: path.win32.dirname(gamePath),
                detached: true,
                stdio: 'ignore',
                shell: false,
                windowsHide: true
            })
        } catch {
            resolve('error')
            return
        }

        if (!gameProcess || typeof gameProcess.once !== 'function') {
            resolve('error')
            return
        }

        gameProcess.once('error', () => resolve('error'))
        gameProcess.once('spawn', () => {
            gameProcess.unref()
            resolve('success')
        })
    })
}

async function openProtocol(target, dependencies) {
    if (!isAllowedProtocol(target)) {
        return 'invalid'
    }

    try {
        const openExternal = dependencies.openExternal ||
            require('electron').shell.openExternal
        await openExternal(target)
        return 'success'
    } catch {
        return 'error'
    }
}

async function launchMinecraftLauncher(target, fileExists, spawnProcess) {
    if (
        path.win32.basename(target).toLowerCase() !==
            'minecraftlauncher.exe' ||
        !isExistingExecutable(target, fileExists)
    ) {
        return 'invalid'
    }

    return spawnExecutable(target, spawnProcess)
}

async function launchGame(game, dependencies = {}) {
    const fileExists = dependencies.fileExists || (gamePath => {
        try {
            return fs.statSync(gamePath).isFile()
        } catch {
            return false
        }
    })

    if (!game || !isExistingExecutable(game.gamePath, fileExists)) {
        return 'invalid'
    }

    const launchAction = getLaunchAction(game)

    if (launchAction.type === 'invalid') {
        return 'invalid'
    }

    if (launchAction.type === 'protocol') {
        return openProtocol(launchAction.target, dependencies)
    }

    if (launchAction.type === 'shortcut') {
        return openGameShortcut(game, launchAction.platform, dependencies)
    }

    if (launchAction.type === 'minecraft-launcher') {
        return launchMinecraftLauncher(
            launchAction.target,
            fileExists,
            dependencies.spawn || spawn
        )
    }

    return spawnExecutable(
        launchAction.target,
        dependencies.spawn || spawn
    )
}

module.exports = {
    launchGame,
    getLaunchAction,
    isAllowedProtocol,
    isValidEpicLaunchTarget,
    isVendorLauncherTarget,
    findGameShortcut
}

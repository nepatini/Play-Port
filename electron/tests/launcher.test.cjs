const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('events')
const fs = require('fs')
const os = require('os')
const path = require('path')
const {
    launchGame,
    getLaunchAction,
    isAllowedProtocol,
    isValidEpicLaunchTarget
} = require('../launcher.cjs')

function createGameFolder() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'playport-launch-'))
}

function createChildProcess() {
    const child = new EventEmitter()
    child.unref = () => {}
    process.nextTick(() => child.emit('spawn'))
    return child
}

test('Steam and Epic use only valid platform-specific launch protocols', () => {
    assert.deepEqual(getLaunchAction({
        platform: 'Steam',
        appId: '440',
        launchType: 'steam',
        gamePath: 'C:\\Games\\Game.exe'
    }), {
        type: 'protocol',
        target: 'steam://rungameid/440'
    })

    const epicTarget =
        'com.epicgames.launcher://apps/ns%3Acatalog%3Aartifact?action=launch&silent=true'
    assert.deepEqual(getLaunchAction({
        platform: 'Epic Games',
        appId: 'game',
        launchType: 'epic',
        launchTarget: epicTarget,
        gamePath: 'C:\\Games\\Epic.exe'
    }), {
        type: 'protocol',
        target: epicTarget
    })
    assert.equal(isAllowedProtocol(epicTarget), true)
    assert.equal(isAllowedProtocol('javascript:alert(1)'), false)
    assert.equal(isValidEpicLaunchTarget(epicTarget), true)
    assert.equal(isValidEpicLaunchTarget('com.epicgames.launcher://apps/evil?action=launch'), false)
})

test('Launcher-dependent platforms do not fall back to their game executables', () => {
    const platforms = [
        'Riot Games',
        'Rockstar Games',
        'Ubisoft Connect',
        'EA App',
        'Battle.net'
    ]

    for (const platform of platforms) {
        assert.deepEqual(getLaunchAction({
            platform,
            gamePath: 'C:\\Games\\Game.exe',
            launchType: 'executable'
        }), {
            type: 'shortcut',
            platform: platform.toLowerCase()
        })
    }
})

test('Malformed Epic launch targets are rejected without opening a URI', async () => {
    let openCount = 0
    const result = await launchGame({
        platform: 'Epic Games',
        launchType: 'epic',
        launchTarget: 'javascript:alert(1)',
        gamePath: 'C:\\Games\\Game.exe'
    }, {
        fileExists: () => true,
        openExternal: async () => {
            openCount += 1
        }
    })

    assert.equal(result, 'invalid')
    assert.equal(openCount, 0)
})

test('Rockstar games use a matching installed launcher shortcut', async () => {
    const folder = createGameFolder()
    const gamePath = path.join(folder, 'GTA5_Enhanced.exe')
    const shortcutPath = path.join(
        folder,
        'Grand Theft Auto V.lnk'
    )
    let openedPath

    try {
        fs.writeFileSync(gamePath, '')
        fs.writeFileSync(shortcutPath, '')

        const result = await launchGame({
            platform: 'Rockstar Games',
            name: 'Grand Theft Auto V Enhanced',
            appId: 'gta5-enhanced',
            gamePath,
            launchType: 'executable'
        }, {
            shortcutDirectories: [folder],
            fileExists: () => true,
            readShortcutLink: () => ({
                target: 'C:\\Program Files\\Rockstar Games\\Launcher\\Launcher.exe',
                args: '-sc:game=gtav'
            }),
            openPath: async target => {
                openedPath = target
                return ''
            }
        })

        assert.equal(result, 'success')
        assert.equal(openedPath, shortcutPath)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('A missing required platform launcher returns a clear launch status', async () => {
    const result = await launchGame({
        platform: 'Rockstar Games',
        name: 'Grand Theft Auto V',
        gamePath: 'C:\\Games\\GTA5.exe'
    }, {
        fileExists: () => true,
        shortcutDirectories: [],
        openPath: async () => ''
    })

    assert.equal(result, 'launcher-not-found')
})

test('A shortcut targeting a non-platform executable is never opened', async () => {
    const folder = createGameFolder()
    const gamePath = path.join(folder, 'LeagueClient.exe')
    const shortcutPath = path.join(folder, 'League of Legends.lnk')
    let openCount = 0

    try {
        fs.writeFileSync(gamePath, '')
        fs.writeFileSync(shortcutPath, '')

        const result = await launchGame({
            platform: 'Riot Games',
            name: 'League of Legends',
            gamePath
        }, {
            shortcutDirectories: [folder],
            fileExists: () => true,
            readShortcutLink: () => ({
                target: 'C:\\Games\\League of Legends\\LeagueClient.exe'
            }),
            openPath: async () => {
                openCount += 1
                return ''
            }
        })

        assert.equal(result, 'launcher-not-found')
        assert.equal(openCount, 0)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Minecraft uses the registered local launcher executable', async () => {
    const folder = createGameFolder()
    const launcherPath = path.join(folder, 'MinecraftLauncher.exe')
    let spawned

    try {
        fs.writeFileSync(launcherPath, '')
        const result = await launchGame({
            platform: 'Minecraft Launcher',
            gamePath: launcherPath,
            launchTarget: launcherPath,
            launchType: 'minecraft-launcher'
        }, {
            fileExists: () => true,
            spawn(executable, args, options) {
                spawned = { executable, args, options }
                return createChildProcess()
            }
        })

        assert.equal(result, 'success')
        assert.equal(spawned.executable, launcherPath)
        assert.deepEqual(spawned.args, [])
        assert.equal(spawned.options.shell, false)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Manual and GOG games can launch their existing local executable safely', async () => {
    const folder = createGameFolder()
    const gamePath = path.join(folder, 'Game.exe')
    let spawned

    try {
        fs.writeFileSync(gamePath, '')

        const result = await launchGame({
            platform: 'GOG',
            gamePath,
            launchTarget: 'javascript:alert(1)'
        }, {
            fileExists: () => true,
            spawn(executable, args, options) {
                spawned = { executable, args, options }
                return createChildProcess()
            }
        })

        assert.equal(result, 'success')
        assert.equal(spawned.executable, gamePath)
        assert.deepEqual(spawned.args, [])
        assert.equal(spawned.options.shell, false)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true })
    }
})

test('Missing local game executables are rejected without launching', async () => {
    let launchCount = 0
    const result = await launchGame({
        platform: 'Manual',
        gamePath: path.join(os.tmpdir(), 'missing-playport-game.exe')
    }, {
        spawn() {
            launchCount += 1
        }
    })

    assert.equal(result, 'invalid')
    assert.equal(launchCount, 0)
})

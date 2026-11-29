const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const {
    launchGame,
    getLaunchAction,
    isAllowedProtocol,
    isValidEpicLaunchTarget
} = require('../launcher.cjs')
const { getRiotShortcutArgs } = require('../launchers/riot.cjs')
const { getRockstarShortcutArgs } = require('../launchers/rockstar.cjs')
const { getUbisoftShortcutArgs } = require('../launchers/ubisoft.cjs')
const { getEaShortcutArgs } = require('../launchers/ea.cjs')
const { getBattleNetShortcutArgs } = require('../launchers/battleNet.cjs')
const { getGalaxyShortcutArgs } = require('../launchers/gog.cjs')

const environment = {
    WINDIR: 'C:\\Windows',
    ProgramFiles: 'C:\\Program Files',
    'ProgramFiles(x86)': 'C:\\Program Files (x86)',
    LOCALAPPDATA: 'C:\\Users\\Tester\\AppData\\Local',
    SystemDrive: 'C:'
}

function createChildProcess() {
    const child = new EventEmitter()
    child.unref = () => {}
    process.nextTick(() => child.emit('spawn'))
    return child
}

function createOptions(games, existingPaths = [], overrides = {}) {
    const normalizedPaths = existingPaths.map(file => file.toLowerCase())

    return {
        environment,
        findLocalGames: async () => games,
        realpath: file => file,
        fileExists: file => normalizedPaths.includes(file.toLowerCase()),
        readRegistryEntries: async () => [],
        shortcutDirectories: [],
        ...overrides
    }
}

function createFileEntry(name) {
    return {
        name,
        isDirectory: () => false,
        isSymbolicLink: () => false,
        isFile: () => true
    }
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

test('Publisher launch arguments must match the installed game identifiers', () => {
    assert.deepEqual(
        getRiotShortcutArgs(
            '--launch-product=valorant --launch-patchline=live',
            { appId: 'valorant' }
        ),
        ['--launch-product=valorant', '--launch-patchline=live']
    )
    assert.equal(
        getRiotShortcutArgs(
            '--launch-product=valorant --launch-patchline=live',
            { appId: 'league_of_legends' }
        ),
        null
    )

    assert.deepEqual(
        getRockstarShortcutArgs('-sc:game=gtav', { appId: 'gtav' }),
        ['-sc:game=gtav']
    )
    assert.deepEqual(
        getUbisoftShortcutArgs('uplay://launch/123/0', { appId: '123' }),
        ['uplay://launch/123/0']
    )
    assert.deepEqual(
        getEaShortcutArgs(
            'origin2://game/launch/?offerIds=offer123',
            { appId: 'offer123' }
        ),
        ['origin2://game/launch/?offerIds=offer123']
    )
    assert.deepEqual(
        getBattleNetShortcutArgs('--exec="launch wow"', { appId: 'wow' }),
        ['--exec=launch wow']
    )
    assert.deepEqual(
        getGalaxyShortcutArgs(
            '/command=runGame /gameId=123 /path="D:\\GOG Games\\Example"',
            {
                appId: '123',
                gamePath: 'D:\\GOG Games\\Example\\Game.exe'
            }
        ),
        ['/command=runGame', '/gameId=123', '/path=D:\\GOG Games\\Example']
    )

    assert.equal(isAllowedProtocol('uplay://launch/123/0'), true)
    assert.equal(
        isAllowedProtocol('origin2://game/launch/?offerIds=offer123'),
        true
    )
})

test('Malformed Epic launch targets are rejected without opening a URI', async () => {
    let openCount = 0
    const game = {
        platform: 'Epic Games',
        launchType: 'epic',
        launchTarget: 'javascript:alert(1)',
        gamePath: 'D:\\Games\\Epic\\Game.exe'
    }
    const result = await launchGame(game, createOptions(
        [game],
        [game.gamePath],
        { openExternal: async () => { openCount += 1 } }
    ))

    assert.equal(result, 'invalid')
    assert.equal(openCount, 0)
})

test('Steam starts a closed launcher and sends a game-specific request', async () => {
    const game = {
        platform: 'Steam',
        appId: '440',
        launchType: 'steam',
        gamePath: 'D:\\SteamLibrary\\steamapps\\common\\Game\\Game.exe'
    }
    let openedUri
    const result = await launchGame(game, createOptions(
        [game],
        [game.gamePath, 'C:\\Program Files (x86)\\Steam\\Steam.exe'],
        {
            getApplicationForProtocol: async () => ({
                path: 'C:\\Program Files (x86)\\Steam\\Steam.exe'
            }),
            openExternal: async uri => { openedUri = uri }
        }
    ))

    assert.equal(result, 'requested')
    assert.equal(openedUri, 'steam://rungameid/440')
})

test('Rockstar games use a matching installed launcher shortcut', async () => {
    const game = {
        platform: 'Rockstar Games',
        name: 'Grand Theft Auto V',
        appId: 'gtav',
        gamePath: 'D:\\Games\\Grand Theft Auto V\\GTA5.exe'
    }
    const shortcutPath = 'C:\\Shortcuts\\Grand Theft Auto V.lnk'
    let openedPath
    const result = await launchGame(game, createOptions(
        [game],
        [game.gamePath, 'C:\\Program Files\\Rockstar Games\\Launcher\\Launcher.exe'],
        {
            shortcutDirectories: ['C:\\Shortcuts'],
            readDirectory: async () => [createFileEntry('Grand Theft Auto V.lnk')],
            readShortcutLink: () => ({
                target: 'C:\\Program Files\\Rockstar Games\\Launcher\\Launcher.exe',
                args: '-sc:game=gtav'
            }),
            spawn(executable, args, options) {
                openedPath = { executable, args, options }
                return createChildProcess()
            }
        }
    ))

    assert.equal(result, 'requested')
    assert.equal(openedPath.executable, 'C:\\Program Files\\Rockstar Games\\Launcher\\Launcher.exe')
    assert.deepEqual(openedPath.args, ['-sc:game=gtav'])
    assert.equal(openedPath.options.shell, false)
    assert.notEqual(openedPath.executable, shortcutPath)
})

test('A missing required platform launcher returns a clear launch status', async () => {
    const game = {
        platform: 'Rockstar Games',
        name: 'Grand Theft Auto V',
        gamePath: 'D:\\Games\\GTA5.exe'
    }
    const result = await launchGame(game, createOptions([game], [game.gamePath]))

    assert.equal(result, 'launcher-not-found')
})

test('A shortcut targeting a non-platform executable is never opened', async () => {
    const game = {
        platform: 'Riot Games',
        name: 'League of Legends',
        appId: 'league_of_legends',
        gamePath: 'D:\\Riot Games\\League of Legends\\LeagueClient.exe'
    }
    let launchCount = 0
    const result = await launchGame(game, createOptions(
        [game],
        [game.gamePath],
        {
            shortcutDirectories: ['C:\\Shortcuts'],
            readDirectory: async () => [createFileEntry('League of Legends.lnk')],
            readShortcutLink: () => ({
                target: 'D:\\Games\\League of Legends\\LeagueClient.exe',
                args: '--launch-product=league_of_legends --launch-patchline=live'
            }),
            spawn() {
                launchCount += 1
                return createChildProcess()
            }
        }
    ))

    assert.equal(result, 'launcher-not-found')
    assert.equal(launchCount, 0)
})

test('Minecraft opens its registered launcher without claiming the game started', async () => {
    const launcherPath = 'D:\\Minecraft\\MinecraftLauncher.exe'
    const game = {
        platform: 'Minecraft Launcher',
        gamePath: launcherPath,
        launchTarget: launcherPath,
        launchType: 'minecraft-launcher'
    }
    let spawned
    const result = await launchGame(game, createOptions(
        [game],
        [launcherPath],
        {
            spawn(executable, args, options) {
                spawned = { executable, args, options }
                return createChildProcess()
            }
        }
    ))

    assert.equal(result, 'launcher-opened')
    assert.equal(spawned.executable, launcherPath)
    assert.deepEqual(spawned.args, [])
    assert.equal(spawned.options.shell, false)
})

test('Manual and standalone GOG games can launch their local executable', async () => {
    const manualPath = 'D:\\Manual Games\\Manual.exe'
    const manualGame = { platform: 'Manual', gamePath: manualPath }
    let spawned
    const manualResult = await launchGame(manualGame, createOptions(
        [],
        [manualPath],
        {
            isApproved: () => true,
            spawn(executable, args, options) {
                spawned = { executable, args, options }
                return createChildProcess()
            }
        }
    ))
    assert.equal(manualResult, 'process-started')
    assert.equal(spawned.executable, manualPath)
    assert.deepEqual(spawned.args, [])
    assert.equal(spawned.options.shell, false)

    const gogPath = 'D:\\GOG Games\\Standalone\\Game.exe'
    const gogGame = {
        platform: 'GOG',
        gamePath: gogPath,
        launchTarget: 'javascript:alert(1)'
    }
    const gogResult = await launchGame(gogGame, createOptions(
        [gogGame],
        [gogPath],
        {
            spawn(executable, args, options) {
                spawned = { executable, args, options }
                return createChildProcess()
            }
        }
    ))
    assert.equal(gogResult, 'process-started')
    assert.equal(spawned.executable, gogPath)
})

test('Unapproved manual games require confirmation before launch', async () => {
    const gamePath = 'D:\\Manual Games\\Unapproved.exe'
    const game = { platform: 'Manual', gamePath }
    const result = await launchGame(game, createOptions([], [gamePath]))

    assert.equal(result, 'approval-required')
})

test('Missing local game executables are rejected without launching', async () => {
    let launchCount = 0
    const game = {
        platform: 'Manual',
        gamePath: 'D:\\Manual Games\\Missing.exe'
    }
    const result = await launchGame(game, createOptions(
        [],
        [],
        {
            isApproved: () => true,
            spawn() {
                launchCount += 1
                return createChildProcess()
            }
        }
    ))

    assert.equal(result, 'files-missing')
    assert.equal(launchCount, 0)
})

test('Script paths are never accepted as game executables', async () => {
    const result = await launchGame({
        platform: 'Manual',
        gamePath: 'D:\\Manual Games\\game.cmd'
    })

    assert.equal(result, 'invalid')
})

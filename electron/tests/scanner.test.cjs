const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const steamScanner = require('../scanners/steam.cjs')
const epicScanner = require('../scanners/epic.cjs')
const riotScanner = require('../scanners/riot.cjs')
const ubisoftScanner = require('../scanners/ubisoft.cjs')
const eaScanner = require('../scanners/ea.cjs')
const battleNetScanner = require('../scanners/battleNet.cjs')
const gogScanner = require('../scanners/gog.cjs')
const rockstarScanner = require('../scanners/rockstar.cjs')
const minecraftScanner = require('../scanners/minecraft.cjs')
const registryScanner = require('../registry.cjs')
const folderScanner = require('../scanners/folderScanner.cjs')
const { scanGames } = require('../scanner.cjs')
const { mergeGames } = require('../scanners/utils.cjs')

test('Duplicate games are removed and platform results take priority', () => {
    const steamGame = {
        name: 'Installed by Steam',
        gamePath: 'C:\\Games\\Example\\game.exe',
        platform: 'Steam',
        appId: '123'
    }
    const duplicatePath = {
        name: 'Universal candidate',
        gamePath: 'c:/games/example/./GAME.exe',
        platform: 'Unknown',
        appId: null
    }
    const duplicateAppId = {
        name: 'Steam duplicate',
        gamePath: 'C:\\Other\\game.exe',
        platform: 'Steam',
        appId: '123'
    }
    const sameAppIdDifferentPlatform = {
        name: 'GOG title',
        gamePath: 'C:\\GOG\\title.exe',
        platform: 'GOG',
        appId: '123'
    }

    assert.deepEqual(
        mergeGames(
            [steamGame, duplicateAppId],
            [duplicatePath, sameAppIdDifferentPlatform]
        ),
        [steamGame, sameAppIdDifferentPlatform]
    )
})

test('Common scan result filtering excludes auxiliary software records', () => {
    const auxiliaryNames = [
        'Launcher Prerequisites (x64)',
        'Game Redistributables',
        'Runtime Components',
        'Windows SDK',
        'Graphics Drivers',
        'Launcher Components',
        'Game Updates',
        'Game Uninstaller'
    ]

    assert.deepEqual(mergeGames(auxiliaryNames.map((name, index) => ({
        name,
        gamePath: `C:\\Games\\Auxiliary${index}.exe`,
        platform: 'Unknown',
        appId: null
    }))), [])
})

test('Quick scans known sources and Full Scan forwards detected libraries without executable search', async () => {
    const modules = [
        steamScanner,
        epicScanner,
        riotScanner,
        ubisoftScanner,
        eaScanner,
        battleNetScanner,
        gogScanner,
        rockstarScanner,
        minecraftScanner,
        registryScanner
    ]
    const originalScans = modules.map(module => module.scan)
    const originalLibraryFolderLookups = modules.map(module =>
        module.getLibraryFolders
    )
    const originalFolderScan = folderScanner.scan
    const originalConsoleError = console.error
    const steamGame = {
        name: 'Known game',
        gamePath: 'C:\\Games\\Known\\game.exe',
        platform: 'Steam',
        appId: 'known-id'
    }
    const libraryGame = {
        name: 'Additional Steam game',
        gamePath: 'C:\\Games\\SteamLibrary\\steamapps\\common\\Other\\Other.exe',
        platform: 'Steam',
        appId: 'other-id'
    }
    const errors = []
    let fullLibraryScans = 0
    let forwardedFolders = []
    let configuredLibrariesReceived = []

    try {
        for (const module of modules) {
            module.scan = async () => []
            if (module.getLibraryFolders) {
                module.getLibraryFolders = async () => []
            }
        }

        steamScanner.getLibraryFolders = async () => [
            'C:\\Registry\\SteamLibrary\\steamapps'
        ]
        steamScanner.scan = async options => {
            if (options && options.libraryFolders) {
                forwardedFolders = options.libraryFolders
                return [libraryGame]
            }
            return [steamGame]
        }
        epicScanner.scan = async () => {
            throw new Error('Epic scan failed')
        }
        folderScanner.scan = async options => {
            fullLibraryScans += 1
            configuredLibrariesReceived = options.configuredLibraries
            return [{
                platform: 'Steam',
                path: 'C:\\Games\\SteamLibrary\\steamapps'
            }]
        }
        console.error = (...args) => errors.push(args)

        assert.deepEqual(await scanGames(), [steamGame])
        assert.equal(fullLibraryScans, 0)

        assert.deepEqual(
            await scanGames('full'),
            [steamGame, libraryGame]
        )
        assert.equal(fullLibraryScans, 1)
        assert.deepEqual(forwardedFolders, [
            'C:\\Games\\SteamLibrary\\steamapps'
        ])
        assert.deepEqual(configuredLibrariesReceived, [{
            platform: 'Steam',
            path: 'C:\\Registry\\SteamLibrary\\steamapps'
        }])
        assert.equal(errors.length, 2)
        assert.match(errors[0][0], /Epic Games scan failed/)

        const cancelledFolderScan = new Error('Full Scan cancelled')
        cancelledFolderScan.name = 'AbortError'
        folderScanner.scan = async () => {
            throw cancelledFolderScan
        }
        await assert.rejects(scanGames('full'), /Full Scan cancelled/)
    } finally {
        modules.forEach((module, index) => {
            module.scan = originalScans[index]
            if (originalLibraryFolderLookups[index]) {
                module.getLibraryFolders = originalLibraryFolderLookups[index]
            }
        })
        folderScanner.scan = originalFolderScan
        console.error = originalConsoleError
    }
})

test('Unknown scan modes are rejected', async () => {
    await assert.rejects(scanGames('deep'), /Unknown scan mode/)
})

test('Quick Scan skips custom disk libraries that Full Scan discovers and dispatches', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playport-scan-modes-'))
    const steamApps = path.join(root, 'Custom Storage', 'Games', 'steamapps')
    fs.mkdirSync(steamApps, { recursive: true })
    fs.writeFileSync(
        path.join(steamApps, 'appmanifest_234.acf'),
        '"appid" "234"'
    )

    const modules = [
        steamScanner,
        epicScanner,
        riotScanner,
        ubisoftScanner,
        eaScanner,
        battleNetScanner,
        gogScanner,
        rockstarScanner,
        minecraftScanner,
        registryScanner
    ]
    const originalScans = modules.map(module => module.scan)
    const originalLibraryFolderLookups = modules.map(module =>
        module.getLibraryFolders
    )
    const game = {
        name: 'Custom Steam Game',
        gamePath: path.join(steamApps, 'common', 'Game', 'Game.exe'),
        platform: 'Steam',
        appId: '234'
    }
    let forwardedFolders = []
    let discoveredLibraries = []

    try {
        for (const module of modules) {
            module.scan = async () => []
            if (module.getLibraryFolders) {
                module.getLibraryFolders = async () => []
            }
        }

        steamScanner.scan = async options => {
            forwardedFolders = options.libraryFolders || []
            return forwardedFolders.includes(steamApps) ? [game] : []
        }

        assert.deepEqual(await scanGames('quick', { drives: [root] }), [])
        assert.deepEqual(
            await scanGames('quick', {
                verifiedLibraries: [{ platform: 'Steam', path: steamApps }]
            }),
            []
        )
        assert.deepEqual(forwardedFolders, [])

        const fullScan = await scanGames('full', {
            drives: [root],
            onLibraries: libraries => {
                discoveredLibraries = libraries
            }
        })

        assert.deepEqual(fullScan, [game])
        assert.ok(discoveredLibraries.some(library =>
            library.platform === 'Steam' && library.path === steamApps
        ))
        assert.deepEqual(forwardedFolders, [steamApps])
    } finally {
        modules.forEach((module, index) => {
            module.scan = originalScans[index]
            if (originalLibraryFolderLookups[index]) {
                module.getLibraryFolders = originalLibraryFolderLookups[index]
            }
        })
        fs.rmSync(root, { recursive: true, force: true })
    }
})

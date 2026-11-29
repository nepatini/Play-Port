const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const epicScanner = require('../scanners/epic.cjs')
const steamScanner = require('../scanners/steam.cjs')
const { parseLocalDriveOutput } = require('../drives.cjs')
const folderScanner = require('../scanners/folderScanner.cjs')
const ubisoftScanner = require('../scanners/ubisoft.cjs')
const eaScanner = require('../scanners/ea.cjs')
const battleNetScanner = require('../scanners/battleNet.cjs')
const gogScanner = require('../scanners/gog.cjs')
const rockstarScanner = require('../scanners/rockstar.cjs')
const minecraftScanner = require('../scanners/minecraft.cjs')
const { detectGame } = require('../scanners/gameDetector.cjs')
const {
    parseRegistryOutput,
    scanRegistryEntries
} = require('../registry.cjs')

function createTemporaryDirectory() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'playport-scanner-'))
}

test('Local drive output keeps drive letters and excludes non-local paths', () => {
    assert.deepEqual(
        parseLocalDriveOutput('C:\r\nD:\r\n\\\\server\\share\r\ninvalid'),
        ['C:\\', 'D:\\']
    )
})

test('Folder scan ignores arbitrary executables without a validated library structure', async () => {
    const root = createTemporaryDirectory()

    try {
        const modulesFolder = path.join(root, 'node_modules', 'package')
        const recycleFolder = path.join(root, '$Recycle.Bin', 'old')
        const databaseFolder = path.join(root, 'MySQL Server 8.0', 'bin')
        const sdkFolder = path.join(root, 'Windows SDK', 'bin')
        const toolsFolder = path.join(root, 'Games', 'Tools')

        fs.mkdirSync(modulesFolder, { recursive: true })
        fs.mkdirSync(recycleFolder, { recursive: true })
        fs.mkdirSync(databaseFolder, { recursive: true })
        fs.mkdirSync(sdkFolder, { recursive: true })
        fs.mkdirSync(toolsFolder, { recursive: true })
        fs.writeFileSync(path.join(root, 'setup.exe'), '')
        fs.writeFileSync(path.join(root, 'GameInstaller.exe'), '')
        fs.writeFileSync(path.join(root, 'updater.exe'), '')
        fs.writeFileSync(path.join(root, 'unins000.exe'), '')
        fs.writeFileSync(path.join(root, 'perror.exe'), '')
        fs.writeFileSync(path.join(root, 'replace.exe'), '')
        fs.writeFileSync(path.join(root, 'sst_dump.exe'), '')
        fs.writeFileSync(path.join(root, 'desetup2.exe'), '')
        fs.writeFileSync(path.join(root, 'fsynonym.exe'), '')
        fs.writeFileSync(path.join(root, 'limits.exe'), '')
        fs.writeFileSync(path.join(root, 'loader.exe'), '')
        fs.writeFileSync(path.join(root, 'malias.exe'), '')
        fs.writeFileSync(path.join(root, 'mbxmaint.exe'), '')
        fs.writeFileSync(path.join(root, 'mbxmaint_ui.exe'), '')
        fs.writeFileSync(path.join(root, 'mercury.exe'), '')
        fs.writeFileSync(path.join(root, 'ordinary-tool.exe'), '')
        fs.writeFileSync(path.join(databaseFolder, 'mysql.exe'), '')
        fs.writeFileSync(path.join(sdkFolder, 'sdk-tool.exe'), '')
        fs.writeFileSync(path.join(root, 'Chrome.exe'), '')
        fs.writeFileSync(path.join(root, 'Code.exe'), '')
        fs.writeFileSync(path.join(root, 'notes.txt'), '')
        fs.writeFileSync(path.join(modulesFolder, 'tool.exe'), '')
        fs.writeFileSync(path.join(recycleFolder, 'oldgame.exe'), '')

        const libraries = await folderScanner.scanDirectories([
            root,
            path.join(root, 'does-not-exist')
        ])

        assert.deepEqual(libraries, [])
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Game detector recognizes an Unreal game layout and ignores weak name-only evidence', async () => {
    const root = createTemporaryDirectory()

    try {
        const gameFolder = path.join(root, 'Fortnite')
        const gamePath = path.join(gameFolder, 'Fortnite.exe')
        fs.mkdirSync(path.join(gameFolder, 'Engine', 'Binaries', 'Win64'), {
            recursive: true
        })
        fs.mkdirSync(path.join(gameFolder, 'Content', 'Paks'), {
            recursive: true
        })
        fs.mkdirSync(path.join(root, 'Ordinary Tool'), { recursive: true })
        fs.writeFileSync(gamePath, '')
        fs.writeFileSync(path.join(root, 'Ordinary Tool', 'OrdinaryTool.exe'), '')

        assert.equal(
            (await detectGame({ name: 'Fortnite', gamePath })).isGame,
            true
        )
        assert.equal(
            (await detectGame({
                name: 'Ordinary Tool',
                gamePath: path.join(root, 'Ordinary Tool', 'OrdinaryTool.exe')
            })).isGame,
            false
        )
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Game detector uses matching executable metadata and rejects developer utilities', async () => {
    const root = createTemporaryDirectory()

    try {
        const gameFolder = path.join(root, 'Cuphead')
        const gamePath = path.join(gameFolder, 'Cuphead.exe')
        fs.mkdirSync(gameFolder, { recursive: true })
        fs.writeFileSync(gamePath, '')

        const game = await detectGame(
            { name: 'Cuphead', gamePath },
            { metadata: { ProductName: 'Cuphead' } }
        )
        const utility = await detectGame(
            { name: 'Cuphead', gamePath },
            { metadata: { ProductName: 'Visual Studio Compiler' } }
        )

        assert.equal(game.isGame, true)
        assert.ok(game.signals.includes('game-metadata-name-match'))
        assert.equal(utility.isGame, false)
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Folder scanner finds validated platform libraries across local drive roots', async () => {
    const firstDrive = createTemporaryDirectory()
    const secondDrive = createTemporaryDirectory()

    try {
        const steamApps = path.join(firstDrive, 'Steam', 'steamapps')
        const secondSteamApps = path.join(secondDrive, 'Library', 'steamapps')
        const epicGame = path.join(secondDrive, 'Epic Games', 'Fortnite')
        const gogGame = path.join(firstDrive, 'Games', 'GOG Games', 'Hades')
        const eaGame = path.join(firstDrive, 'EA Games', 'Example EA Game')
        const blizzardGame = path.join(secondDrive, 'Blizzard Games', 'Example')
        const riotGame = path.join(firstDrive, 'Riot Games', 'League of Legends')
        const ubisoftClient = path.join(secondDrive, 'Ubisoft Game Launcher')
        const ordinaryProgram = path.join(secondDrive, 'Applications', 'Social Club')
        const ordinaryGamesFolder = path.join(firstDrive, 'Games', 'Tools')

        fs.mkdirSync(steamApps, { recursive: true })
        fs.mkdirSync(secondSteamApps, { recursive: true })
        fs.mkdirSync(path.join(epicGame, '.egstore'), { recursive: true })
        fs.mkdirSync(gogGame, { recursive: true })
        fs.mkdirSync(path.join(eaGame, '__Installer'), { recursive: true })
        fs.mkdirSync(path.join(blizzardGame, 'Data'), { recursive: true })
        fs.mkdirSync(riotGame, { recursive: true })
        fs.mkdirSync(ubisoftClient, { recursive: true })
        fs.mkdirSync(ordinaryProgram, { recursive: true })
        fs.mkdirSync(ordinaryGamesFolder, { recursive: true })
        fs.writeFileSync(path.join(steamApps, 'appmanifest_10.acf'), '')
        fs.writeFileSync(path.join(secondSteamApps, 'libraryfolders.vdf'), '')
        fs.writeFileSync(path.join(gogGame, 'goggame-123.info'), '{}')
        fs.writeFileSync(
            path.join(eaGame, '__Installer', 'installerdata.xml'),
            '<installer/>'
        )
        fs.writeFileSync(path.join(blizzardGame, '.build.info'), '')
        fs.writeFileSync(path.join(riotGame, 'LeagueClient.exe'), '')
        fs.writeFileSync(path.join(ubisoftClient, 'UbisoftConnect.exe'), '')
        fs.writeFileSync(path.join(ordinaryProgram, 'SocialClubHelper.exe'), '')
        fs.writeFileSync(path.join(ordinaryGamesFolder, 'copilotapp.exe'), '')

        const libraries = await folderScanner.scanDirectories([
            firstDrive,
            secondDrive
        ])

        assert.deepEqual(
            libraries.map(library => library.platform).sort(),
            [
                'Battle.net',
                'EA App',
                'Epic Games',
                'GOG',
                'Riot Games',
                'Steam',
                'Steam',
                'Ubisoft Connect'
            ].sort()
        )
        assert.ok(libraries.some(library =>
            library.platform === 'Steam' && library.path === steamApps
        ))
        assert.ok(libraries.some(library =>
            library.platform === 'Steam' && library.path === secondSteamApps
        ))
        assert.ok(libraries.some(library =>
            library.platform === 'Epic Games' && library.path === epicGame
        ))
        assert.ok(libraries.some(library =>
            library.platform === 'GOG' && library.path === gogGame
        ))
        assert.ok(!libraries.some(library =>
            library.path.includes('Social Club') ||
            library.path.includes('Tools')
        ))
    } finally {
        fs.rmSync(firstDrive, { recursive: true, force: true })
        fs.rmSync(secondDrive, { recursive: true, force: true })
    }
})

test('Folder scanner responds to cancellation', async () => {
    const controller = new AbortController()
    controller.abort()

    await assert.rejects(
        folderScanner.scanDirectories([], controller.signal),
        { name: 'AbortError' }
    )
})

test('Folder scanner accepts existing platform paths supplied by registry or configuration', async () => {
    const root = createTemporaryDirectory()
    const registeredGameFolder = path.join(root, 'Registry Installed Game')
    fs.mkdirSync(registeredGameFolder, { recursive: true })

    try {
        const libraries = await folderScanner.scan({
            drives: [],
            configuredLibraries: [
                { platform: 'GOG', path: registeredGameFolder },
                { platform: 'Unknown', path: registeredGameFolder }
            ]
        })

        assert.deepEqual(libraries, [{
            platform: 'GOG',
            path: registeredGameFolder
        }])
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Steam library discovery includes multiple drives and registered install paths', () => {
    const firstDrive = createTemporaryDirectory()
    const secondDrive = createTemporaryDirectory()
    const customInstall = path.join(createTemporaryDirectory(), 'SteamClient')

    try {
        const steamInstall = path.join(
            firstDrive,
            'Program Files (x86)',
            'Steam'
        )
        const primarySteamApps = path.join(steamInstall, 'steamapps')
        const secondaryLibrary = path.join(secondDrive, 'Library')
        const secondarySteamApps = path.join(secondaryLibrary, 'steamapps')
        const registeredSteamApps = path.join(customInstall, 'steamapps')
        fs.mkdirSync(primarySteamApps, { recursive: true })
        fs.mkdirSync(secondarySteamApps, { recursive: true })
        fs.mkdirSync(registeredSteamApps, { recursive: true })
        fs.writeFileSync(
            path.join(primarySteamApps, 'libraryfolders.vdf'),
            `"path" "${secondaryLibrary}"`
        )

        assert.deepEqual(
            new Set(steamScanner.getSteamLibraries(
                [firstDrive, secondDrive],
                [customInstall]
            )),
            new Set([
                primarySteamApps,
                secondarySteamApps,
                registeredSteamApps
            ])
        )
    } finally {
        fs.rmSync(firstDrive, { recursive: true, force: true })
        fs.rmSync(secondDrive, { recursive: true, force: true })
        fs.rmSync(path.dirname(customInstall), {
            recursive: true,
            force: true
        })
    }
})

test('Epic scanner reads a temporary manifest and ignores missing executables', async () => {
    const programData = createTemporaryDirectory()
    const originalProgramData = process.env.ProgramData

    try {
        const manifestDirectory = path.join(
            programData,
            'Epic',
            'EpicGamesLauncher',
            'Data',
            'Manifests'
        )
        const installDirectory = path.join(programData, 'Installed Game')
        fs.mkdirSync(manifestDirectory, { recursive: true })
        fs.mkdirSync(installDirectory, { recursive: true })
        fs.writeFileSync(path.join(installDirectory, 'Game.exe'), '')
        fs.writeFileSync(
            path.join(manifestDirectory, 'installed.item'),
            JSON.stringify({
                AppName: 'game-app-id',
                Namespace: 'game-namespace',
                CatalogItemId: 'catalog-id',
                ArtifactId: 'artifact-id',
                DisplayName: 'Installed Game',
                InstallLocation: installDirectory,
                LaunchExecutable: 'Game.exe'
            })
        )
        fs.writeFileSync(
            path.join(manifestDirectory, 'missing.item'),
            JSON.stringify({
                AppName: 'missing-app-id',
                DisplayName: 'Missing Game',
                InstallLocation: installDirectory,
                LaunchExecutable: 'Missing.exe'
            })
        )
        process.env.ProgramData = programData

        assert.deepEqual(await epicScanner.getLibraryFolders(), [
            installDirectory
        ])
        assert.deepEqual(await epicScanner.scan(), [{
            name: 'Installed Game',
            gamePath: path.join(installDirectory, 'Game.exe'),
            platform: 'Epic Games',
            appId: 'game-app-id',
            launchTarget: 'com.epicgames.launcher://apps/game-namespace%3Acatalog-id%3Aartifact-id?action=launch&silent=true',
            launchType: 'epic'
        }])
    } finally {
        if (originalProgramData === undefined) {
            delete process.env.ProgramData
        } else {
            process.env.ProgramData = originalProgramData
        }

        fs.rmSync(programData, { recursive: true, force: true })
    }
})

test('Registry parser and scanner require game evidence and filter common applications', async () => {
    const root = createTemporaryDirectory()

    try {
        const installDirectory = path.join(root, 'Games', 'Hollow Knight')
        const executable = path.join(installDirectory, 'Hollow Knight.exe')
        fs.mkdirSync(installDirectory, { recursive: true })
        fs.mkdirSync(path.join(installDirectory, 'Hollow Knight_Data'))
        fs.writeFileSync(executable, '')
        fs.writeFileSync(path.join(installDirectory, 'UnityPlayer.dll'), '')

        const outputPath = path.join(root, 'registry-output.txt')
        fs.writeFileSync(outputPath, [
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Game',
            '    DisplayName    REG_SZ    Hollow Knight',
            `    Publisher    REG_SZ    Team Cherry`,
            `    InstallLocation    REG_SZ    ${installDirectory}`,
            `    DisplayIcon    REG_SZ    "${executable}",0`,
            '',
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Browser',
            '    DisplayName    REG_SZ    Example Browser',
            '    Publisher    REG_SZ    Example Software',
            `    InstallLocation    REG_SZ    ${installDirectory}`,
            `    DisplayIcon    REG_SZ    "${executable}",0`,
            ''
        ].join('\r\n'))

        const entries = parseRegistryOutput(
            fs.readFileSync(outputPath, 'utf8')
        )

        assert.equal(entries.length, 2)
        assert.deepEqual(await scanRegistryEntries(entries), [{
            name: 'Hollow Knight',
            gamePath: executable,
            platform: 'Unknown',
            appId: null,
            launchTarget: executable,
            launchType: 'executable'
        }])
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Registry scanner rejects launcher prerequisites and publisher-only entries', async () => {
    const root = createTemporaryDirectory()

    try {
        const prerequisiteFolder = path.join(
            root,
            'Games',
            'Launcher Prerequisites (x64)'
        )
        const ordinaryGameFolder = path.join(root, 'Games', 'Registered App')
        fs.mkdirSync(prerequisiteFolder, { recursive: true })
        fs.mkdirSync(ordinaryGameFolder, { recursive: true })

        const prerequisiteExecutable = path.join(
            prerequisiteFolder,
            'LauncherPrerequisites.exe'
        )
        const ordinaryExecutable = path.join(ordinaryGameFolder, 'RegisteredApp.exe')
        fs.writeFileSync(prerequisiteExecutable, '')
        fs.writeFileSync(ordinaryExecutable, '')

        const entries = [
            {
                key: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Games\\LauncherPrerequisites',
                values: {
                    DisplayName: 'Launcher Prerequisites (x64)',
                    Publisher: 'Epic Games',
                    InstallLocation: prerequisiteFolder,
                    DisplayIcon: `"${prerequisiteExecutable}",0`
                }
            },
            {
                key: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Games\\RegisteredApp',
                values: {
                    DisplayName: 'Registered App',
                    Publisher: 'Valve',
                    InstallLocation: ordinaryGameFolder,
                    DisplayIcon: `"${ordinaryExecutable}",0`
                }
            }
        ]

        assert.deepEqual(
            await scanRegistryEntries(entries, undefined, {
                readMetadata: async () => ({})
            }),
            []
        )
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('New platform scanners map registry installation data to game records', async () => {
    const root = createTemporaryDirectory()

    try {
        const platformEntries = [
            {
                scanner: ubisoftScanner,
                platform: 'Ubisoft Connect',
                id: 'ubi-123',
                values: {
                    DisplayName: 'Ubisoft Game',
                    InstallDir: path.join(root, 'Ubisoft Game'),
                    GameId: 'ubi-123'
                },
                executable: 'UbisoftGame.exe'
            },
            {
                scanner: eaScanner,
                platform: 'EA App',
                id: 'ea-123',
                values: {
                    DisplayName: 'EA Game',
                    'Install Dir': path.join(root, 'EA Game'),
                    GameExe: path.join(root, 'EA Game', 'EAGame.exe'),
                    ProductCode: 'ea-123'
                },
                executable: 'EAGame.exe'
            },
            {
                scanner: battleNetScanner,
                platform: 'Battle.net',
                id: 'battlenet-123',
                values: {
                    DisplayName: 'Blizzard Game',
                    Program: path.join(root, 'BlizzardGame.exe'),
                    UID: 'battlenet-123'
                },
                executable: 'BlizzardGame.exe'
            },
            {
                scanner: gogScanner,
                platform: 'GOG',
                id: 'gog-123',
                values: {
                    gameName: 'GOG Game',
                    path: path.join(root, 'GOG Game'),
                    exe: 'GOGGame.exe',
                    gameId: 'gog-123'
                },
                executable: 'GOGGame.exe'
            }
        ]

        for (const entry of platformEntries) {
            const installDirectory = entry.values.InstallDir ||
                entry.values['Install Dir'] ||
                entry.values.path

            if (installDirectory) {
                fs.mkdirSync(installDirectory, { recursive: true })
            }

            const executablePath = entry.values.GameExe ||
                entry.values.Program ||
                path.join(installDirectory, entry.executable)

            fs.writeFileSync(executablePath, '')
            entry.gamePath = executablePath
        }

        for (const entry of platformEntries) {
            const games = await entry.scanner.scanEntries([{
                key: `HKEY_LOCAL_MACHINE\\SOFTWARE\\Games\\${entry.id}`,
                values: entry.values
            }])

            assert.deepEqual(games, [{
                name: entry.values.DisplayName ||
                    entry.values.gameName,
                gamePath: entry.gamePath,
                platform: entry.platform,
                appId: entry.id,
                launchTarget: entry.gamePath,
                launchType: entry.platform === 'GOG'
                    ? 'executable'
                    : 'platform'
            }])
        }
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Registry platform scanner can resolve a game in a discovered matching folder', async () => {
    const root = createTemporaryDirectory()

    try {
        const gameFolder = path.join(root, 'Ubisoft Game')
        const executable = path.join(gameFolder, 'UbisoftGame.exe')
        fs.mkdirSync(gameFolder, { recursive: true })
        fs.writeFileSync(path.join(gameFolder, 'OverwolfBrowser.exe'), '')
        fs.writeFileSync(path.join(gameFolder, 'OverwolfHelper.exe'), '')
        fs.writeFileSync(path.join(gameFolder, 'copilotapp.exe'), '')
        fs.writeFileSync(path.join(gameFolder, 'SocialClubHelper.exe'), '')
        fs.writeFileSync(executable, '')

        const games = await ubisoftScanner.scanEntries([{
            key: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Ubisoft\\Launcher\\Installs\\123',
            values: {
                DisplayName: 'Ubisoft Game',
                GameId: '123'
            }
        }], [gameFolder])

        assert.equal(games.length, 1)
        assert.equal(games[0].gamePath, executable)
        assert.equal(games[0].platform, 'Ubisoft Connect')
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Rockstar scanner uses a registered local install and game executable', async () => {
    const root = createTemporaryDirectory()

    try {
        const installDirectory = path.join(root, 'Grand Theft Auto V Enhanced')
        const executable = path.join(installDirectory, 'GTA5_Enhanced.exe')
        fs.mkdirSync(installDirectory, { recursive: true })
        fs.writeFileSync(executable, '')

        const games = await rockstarScanner.scanEntries([{
            key: 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Rockstar Games\\Grand Theft Auto V Enhanced',
            values: {
                DisplayName: 'Grand Theft Auto V Enhanced',
                InstallFolder: installDirectory,
                GameExecutable: executable,
                GameID: 'gta5-enhanced'
            }
        }])

        assert.equal(games.length, 1)
        assert.equal(games[0].gamePath, executable)
        assert.equal(games[0].platform, 'Rockstar Games')
        assert.equal(games[0].appId, 'gta5-enhanced')
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

test('Minecraft scanner requires a registered launcher and installed Java version', async () => {
    const root = createTemporaryDirectory()

    try {
        const launcherPath = path.join(root, 'MinecraftLauncher.exe')
        const minecraftDirectory = path.join(root, '.minecraft')
        const versionDirectory = path.join(
            minecraftDirectory,
            'versions',
            '1.21.4'
        )
        fs.mkdirSync(versionDirectory, { recursive: true })
        fs.writeFileSync(launcherPath, '')
        fs.writeFileSync(
            path.join(versionDirectory, '1.21.4.json'),
            '{}'
        )

        const games = await minecraftScanner.scanEntries([], {
            launcherPath,
            minecraftDirectory
        })

        assert.deepEqual(games, [{
            name: 'Minecraft Java Edition',
            gamePath: launcherPath,
            platform: 'Minecraft Launcher',
            appId: 'java-edition',
            launchTarget: launcherPath,
            launchType: 'minecraft-launcher'
        }])
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
})

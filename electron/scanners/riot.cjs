const fs = require('fs')
const path = require('path')
const { getLocalDrives } = require('../drives.cjs')
const { createGame, throwIfAborted } = require('./utils.cjs')

async function getLibraryFolders() {
    const folders = new Set()
    const configPath = path.join(
        process.env.ProgramData || 'C:\\ProgramData',
        'Riot Games',
        'RiotClientInstalls.json'
    )

    try {
        const content = await fs.promises.readFile(configPath, 'utf8')
        const data = JSON.parse(content)

        for (const folder of Object.keys(data.associated_client || {})) {
            folders.add(path.normalize(folder))
        }
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.warn('Could not read Riot configuration:', error)
        }
    }

    return [...folders]
}

async function addDriveInstallFolders(folders) {
    for (const drive of await getLocalDrives()) {
        const locations = [
            path.join(drive, 'Riot Games'),
            path.join(drive, 'Games', 'Riot Games')
        ]

        for (const location of locations) {
            folders.add(path.join(location, 'League of Legends'))
            folders.add(path.join(location, 'VALORANT'))
        }
    }
}

async function addGameIfInstalled(games, name, gamePath, appId) {
    try {
        if (!(await fs.promises.stat(gamePath)).isFile()) {
            return
        }

        games.push(createGame(name, gamePath, 'Riot Games', appId))
    } catch (error) {
        if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
            console.warn(`Could not check Riot game "${gamePath}":`, error)
        }
    }
}

async function scan(options = {}) {
    const games = []
    const signal = options.signal

    throwIfAborted(signal)
    const folders = new Set(await getLibraryFolders())
    await addDriveInstallFolders(folders)

    for (const folder of options.libraryFolders || []) {
        folders.add(path.normalize(folder))
    }

    for (const folder of folders) {
        throwIfAborted(signal)
        await addGameIfInstalled(
            games,
            'League of Legends',
            path.join(folder, 'LeagueClient.exe'),
            'league_of_legends'
        )

        await addGameIfInstalled(
            games,
            'VALORANT',
            path.join(folder, 'live', 'VALORANT.exe'),
            'valorant'
        )
    }

    return games.filter((game, index, allGames) =>
        allGames.findIndex(candidate =>
            candidate.appId === game.appId
        ) === index
    )
}

module.exports = { scan, getLibraryFolders }

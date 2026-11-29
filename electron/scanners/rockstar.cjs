const { readRegistryEntries } = require('../registryReader.cjs')
const { isExcludedGameRecord } = require('./gameDetector.cjs')
const {
    createGamesFromRegistryEntries,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKLM\\SOFTWARE\\Rockstar Games',
    'HKLM\\SOFTWARE\\WOW6432Node\\Rockstar Games',
    'HKCU\\SOFTWARE\\Rockstar Games'
]

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    return getRegistryInstallDirectories(entries, [
        'InstallFolder',
        'InstallPath',
        'InstallLocation',
        'InstallDir',
        'Path'
    ])
}

async function scanEntries(entries, libraryFolders = [], signal) {
    const gameEntries = entries.filter(entry => {
        const name = entry.values.DisplayName ||
            entry.values.GameName ||
            entry.values.Name ||
            entry.values.Title ||
            ''
        return !isExcludedGameRecord({ name, gamePath: '' })
    })

    return createGamesFromRegistryEntries(
        gameEntries,
        'Rockstar Games',
        {
            name: ['DisplayName', 'GameName', 'Name', 'Title'],
            installDirectory: [
                'InstallFolder',
                'InstallPath',
                'InstallLocation',
                'InstallDir',
                'Path'
            ],
            executable: [
                'GameExecutable',
                'GameExe',
                'Executable',
                'LaunchExecutable',
                'DisplayIcon'
            ],
            appId: ['GameID', 'GameId', 'ProductID', 'ProductId']
        },
        libraryFolders,
        signal
    )
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options.libraryFolders || [], options.signal)
}

module.exports = { scan, scanEntries, getLibraryFolders }

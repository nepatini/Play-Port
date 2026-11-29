const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGamesFromRegistryEntries,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKLM\\SOFTWARE\\GOG.com\\Games',
    'HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games',
    'HKCU\\SOFTWARE\\GOG.com\\Games',
    'HKCU\\SOFTWARE\\WOW6432Node\\GOG.com\\Games'
]

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    return getRegistryInstallDirectories(entries, [
        'path',
        'InstallLocation',
        'InstallDir'
    ])
}

async function scanEntries(entries, libraryFolders = [], signal) {
    return createGamesFromRegistryEntries(entries, 'GOG', {
        name: ['gameName', 'gameNameFallback', 'DisplayName', 'Name'],
        installDirectory: ['path', 'InstallLocation', 'InstallDir'],
        executable: ['exe', 'GameExecutable', 'Executable', 'DisplayIcon'],
        appId: ['gameId', 'GameId', 'ProductId']
    }, libraryFolders, signal)
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options.libraryFolders || [], options.signal)
}

module.exports = { scan, scanEntries, getLibraryFolders }

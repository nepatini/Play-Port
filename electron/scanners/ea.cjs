const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGamesFromRegistryEntries,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKLM\\SOFTWARE\\EA Games',
    'HKLM\\SOFTWARE\\WOW6432Node\\EA Games',
    'HKCU\\SOFTWARE\\EA Games',
    'HKCU\\SOFTWARE\\WOW6432Node\\EA Games'
]

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    return getRegistryInstallDirectories(entries, [
        'Install Dir',
        'InstallDir',
        'InstallLocation',
        'Path'
    ])
}

async function scanEntries(entries, libraryFolders = [], signal) {
    return createGamesFromRegistryEntries(entries, 'EA App', {
        name: ['DisplayName', 'GameName', 'Title'],
        installDirectory: ['Install Dir', 'InstallDir', 'InstallLocation', 'Path'],
        executable: ['GameExecutable', 'GameExe', 'Executable', 'DisplayIcon'],
        appId: ['GameId', 'ProductId', 'ProductCode']
    }, libraryFolders, signal)
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options.libraryFolders || [], options.signal)
}

module.exports = { scan, scanEntries, getLibraryFolders }

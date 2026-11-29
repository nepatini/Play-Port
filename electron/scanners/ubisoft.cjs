const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGamesFromRegistryEntries,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKLM\\SOFTWARE\\Ubisoft\\Launcher\\Installs',
    'HKLM\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs',
    'HKCU\\SOFTWARE\\Ubisoft\\Launcher\\Installs'
]

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    return getRegistryInstallDirectories(entries, [
        'InstallDir',
        'Install Dir',
        'InstallLocation',
        'Path'
    ])
}

async function scanEntries(entries, libraryFolders = [], signal) {
    return createGamesFromRegistryEntries(entries, 'Ubisoft Connect', {
        name: ['DisplayName', 'GameName', 'Name'],
        installDirectory: ['InstallDir', 'Install Dir', 'InstallLocation', 'Path'],
        executable: ['GameExecutable', 'GameExe', 'Executable', 'DisplayIcon'],
        appId: ['GameId', 'ProductId', 'UID']
    }, libraryFolders, signal)
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options.libraryFolders || [], options.signal)
}

module.exports = { scan, scanEntries, getLibraryFolders }

const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGamesFromRegistryEntries,
    getRegistryInstallDirectories,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKCU\\SOFTWARE\\Blizzard Entertainment\\Battle.net\\Launch Points',
    'HKLM\\SOFTWARE\\Blizzard Entertainment\\Battle.net\\Launch Points',
    'HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\Battle.net\\Launch Points',
    'HKLM\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft',
    'HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\World of Warcraft',
    'HKCU\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft'
]

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    return getRegistryInstallDirectories(entries, [
        'InstallPath',
        'InstallDir',
        'InstallLocation',
        'Path'
    ])
}

async function scanEntries(entries, libraryFolders = [], signal) {
    return createGamesFromRegistryEntries(entries, 'Battle.net', {
        name: ['DisplayName', 'GameName', 'Title'],
        installDirectory: ['InstallPath', 'InstallDir', 'InstallLocation', 'Path'],
        executable: ['Program', 'Game', 'GameExecutable', 'GameExe', 'Executable', 'DisplayIcon'],
        appId: ['UID', 'Product', 'ProductCode']
    }, libraryFolders, signal)
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options.libraryFolders || [], options.signal)
}

module.exports = { scan, scanEntries, getLibraryFolders }

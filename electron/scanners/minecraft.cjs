const fs = require('fs')
const path = require('path')
const { readRegistryEntries } = require('../registryReader.cjs')
const {
    createGame,
    getRegistryValue,
    throwIfAborted
} = require('./utils.cjs')

const registryKeys = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\MinecraftLauncher.exe',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\MinecraftLauncher.exe'
]

async function getLauncherPath(entries) {
    for (const entry of entries) {
        const displayName = getRegistryValue(entry, ['DisplayName'])
        const defaultPath = getRegistryValue(entry, ['(Default)'])
        const installDirectory = getRegistryValue(entry, [
            'InstallLocation',
            'InstallDir',
            'Path'
        ])
        const displayIcon = getRegistryValue(entry, ['DisplayIcon'])
        const isLauncherEntry = /minecraft launcher/i.test(displayName) ||
            /App Paths\\MinecraftLauncher\.exe$/i.test(entry.key)

        if (!isLauncherEntry) {
            continue
        }

        const registeredPath = displayIcon || defaultPath
        const executablePath = registeredPath
            ? await resolveExecutablePath(registeredPath, installDirectory)
            : null
        const fallbackPath = installDirectory
            ? path.join(installDirectory, 'MinecraftLauncher.exe')
            : null
        const candidates = [executablePath, fallbackPath].filter(Boolean)

        for (const candidate of candidates) {
            if (
                path.basename(candidate).toLowerCase() ===
                'minecraftlauncher.exe'
            ) {
                try {
                    if ((await fs.promises.stat(candidate)).isFile()) {
                        return candidate
                    }
                } catch {
                    continue
                }
            }
        }
    }

    return null
}

async function resolveExecutablePath(value, installDirectory) {
    const match = String(value).match(/"([^"]+\.exe)"|([^",]+\.exe)/i)
    if (!match) {
        return null
    }

    let executable = (match[1] || match[2]).trim()
    executable = executable.replace(
        /%([^%]+)%/g,
        (placeholder, variable) => process.env[variable] || placeholder
    )

    if (!path.isAbsolute(executable)) {
        if (!installDirectory) {
            return null
        }
        executable = path.join(installDirectory, executable)
    }

    return executable
}

async function hasInstalledJavaVersion(minecraftDirectory) {
    let entries

    try {
        entries = await fs.promises.readdir(
            path.join(minecraftDirectory, 'versions'),
            { withFileTypes: true }
        )
    } catch {
        return false
    }

    for (const entry of entries) {
        if (!entry.isDirectory()) {
            continue
        }

        const versionMetadata = path.join(
            minecraftDirectory,
            'versions',
            entry.name,
            `${entry.name}.json`
        )

        try {
            if ((await fs.promises.stat(versionMetadata)).isFile()) {
                return true
            }
        } catch {
            continue
        }
    }

    return false
}

async function scanEntries(entries, options = {}) {
    throwIfAborted(options.signal)

    const launcherPath = options.launcherPath ||
        await getLauncherPath(entries)
    if (!launcherPath) {
        return []
    }

    const minecraftDirectory = options.minecraftDirectory ||
        path.join(
            process.env.APPDATA || '',
            '.minecraft'
        )
    if (!(await hasInstalledJavaVersion(minecraftDirectory))) {
        return []
    }

    return [createGame(
        'Minecraft Java Edition',
        launcherPath,
        'Minecraft Launcher',
        'java-edition',
        {
            launchTarget: launcherPath,
            launchType: 'minecraft-launcher'
        }
    )]
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(registryKeys)
    return scanEntries(entries, options)
}

async function getLibraryFolders() {
    const entries = await readRegistryEntries(registryKeys)
    const launcherPath = await getLauncherPath(entries)
    return launcherPath ? [path.dirname(launcherPath)] : []
}

module.exports = {
    scan,
    scanEntries,
    getLauncherPath,
    hasInstalledJavaVersion,
    getLibraryFolders
}

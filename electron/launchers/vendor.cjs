const path = require('node:path').win32
const { readRegistryEntries } = require('../registryReader.cjs')
const { isExecutablePath, resolveExecutable } = require('./executable.cjs')

const clients = {
    steam: {
        publisher: /^steam$/,
        paths: ['Steam\\Steam.exe']
    },
    'epic games': {
        publisher: /^epic games launcher$/,
        paths: ['Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe',
            'Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe']
    },
    'riot games': {
        publisher: /^riot client$/,
        paths: ['Riot Games\\Riot Client\\RiotClientServices.exe']
    },
    'rockstar games': {
        publisher: /^rockstar games launcher$/,
        paths: ['Rockstar Games\\Launcher\\Launcher.exe']
    },
    'ubisoft connect': {
        publisher: /^(ubisoft connect|uplay)$/,
        paths: ['Ubisoft\\Ubisoft Game Launcher\\UbisoftConnect.exe',
            'Ubisoft\\Ubisoft Game Launcher\\upc.exe']
    },
    'ea app': {
        publisher: /^(ea app|ea desktop)$/,
        paths: ['Electronic Arts\\EA Desktop\\EA Desktop\\EADesktop.exe']
    },
    'battle.net': {
        publisher: /^battle\.net$/,
        paths: ['Battle.net\\Battle.net.exe', 'Battle.net\\Battle.net Launcher.exe']
    },
    gog: {
        publisher: /^gog galaxy$/,
        paths: ['GOG Galaxy\\GalaxyClient.exe']
    }
}

const uninstallKeys = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
]
const appPathRoots = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\'
]

function isVendorLauncherTarget(platform, file) {
    const client = clients[platform]
    if (!client || !isExecutablePath(file)) {
        return false
    }

    const parts = path.normalize(file).toLowerCase().split('\\')
    return client.paths.some(relative => {
        const [vendor] = relative.toLowerCase().split('\\')
        return parts.slice(1, -1).includes(vendor) &&
            path.basename(relative).toLowerCase() === parts.at(-1)
    })
}

function resolveVendorTarget(platform, file, options) {
    if (!isVendorLauncherTarget(platform, file)) {
        return null
    }
    const resolved = resolveExecutable(file, options)
    return isVendorLauncherTarget(platform, resolved) ? resolved : null
}

function executableFromRegistry(value) {
    return /^(?:"([^"]+\.exe)"|([^"]+?\.exe))(?:,\s*-?\d+)?$/i
        .exec(value || '')?.slice(1).find(Boolean)?.trim()
}

async function findVendorLauncher(platform, options = {}, extraPaths = []) {
    const client = clients[platform]
    if (!client) {
        return null
    }

    const environment = options.environment || process.env
    const bases = [environment.ProgramFiles, environment['ProgramFiles(x86)'],
        environment.LOCALAPPDATA, environment.SystemDrive && environment.SystemDrive + '\\']
    const resolveCandidate = file => resolveVendorTarget(platform, file, options)
    const standardPaths = bases.filter(Boolean).flatMap(base =>
        client.paths.map(relative => path.join(base, relative))
    )
    const preferred = [...extraPaths, ...standardPaths].map(resolveCandidate).find(Boolean)
    if (preferred) {
        return preferred
    }

    const names = [...new Set(client.paths.map(file => path.basename(file)))]
    const readEntries = options.readRegistryEntries || readRegistryEntries
    const appPaths = appPathRoots.flatMap(root => names.map(name => root + name))
    const entries = await readEntries([...appPaths, ...uninstallKeys])
    for (const { key, values } of entries) {
        const isAppPath = /\\app paths\\/i.test(key) && names.some(name =>
            path.basename(key).toLowerCase() === name.toLowerCase()
        )
        if (!isAppPath && !client.publisher.test(String(values.DisplayName).trim().toLowerCase())) {
            continue
        }

        const directory = values.InstallLocation?.replace(/^"|"$/g, '')
        const candidates = [
            executableFromRegistry(values['(Default)']),
            executableFromRegistry(values.DisplayIcon),
            ...names.map(name => directory && path.join(directory, name))
        ]
        const target = candidates.map(resolveCandidate).find(Boolean)
        if (target) {
            return target
        }
    }
    return null
}

module.exports = { isVendorLauncherTarget, resolveVendorTarget, findVendorLauncher }

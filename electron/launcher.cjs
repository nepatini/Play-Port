const path = require('node:path').win32
const { normalizeGamePath } = require('./gameUtils.cjs')
const { isAllowedProtocol, isValidEpicLaunchTarget } = require('./launchers/protocols.cjs')
const { isExecutablePath, resolveExecutable, spawnExecutable } = require('./launchers/executable.cjs')
const { isVendorLauncherTarget, resolveVendorTarget, findVendorLauncher } = require('./launchers/vendor.cjs')
const { findGameShortcut } = require('./launchers/shortcut.cjs')
const { getSteamLaunchAction } = require('./launchers/steam.cjs')
const { getEpicLaunchAction } = require('./launchers/epic.cjs')
const { getMinecraftLaunchAction } = require('./launchers/minecraft.cjs')
const { getRiotClientPaths, getRiotShortcutArgs } = require('./launchers/riot.cjs')
const { getRockstarShortcutArgs } = require('./launchers/rockstar.cjs')
const { getUbisoftShortcutArgs } = require('./launchers/ubisoft.cjs')
const { getEaShortcutArgs } = require('./launchers/ea.cjs')
const { getBattleNetShortcutArgs } = require('./launchers/battleNet.cjs')
const { getGalaxyShortcutArgs } = require('./launchers/gog.cjs')

const storefronts = ['steam', 'epic games']
const platforms = new Map([
    ['steam', { getAction: getSteamLaunchAction }],
    ['epic games', { getAction: getEpicLaunchAction }],
    ['riot games', { getArgs: getRiotShortcutArgs, getPaths: getRiotClientPaths, manualPlay: true }],
    ['rockstar games', { getArgs: getRockstarShortcutArgs }],
    ['ubisoft connect', { getArgs: getUbisoftShortcutArgs, getUri: getUbisoftShortcutArgs }],
    ['ea app', { getArgs: getEaShortcutArgs, getUri: getEaShortcutArgs }],
    ['battle.net', { getArgs: getBattleNetShortcutArgs }],
    ['gog', { getArgs: getGalaxyShortcutArgs }],
    ['minecraft launcher', { getAction: getMinecraftLaunchAction }]
])

function platformOf(game) {
    return String(game.platform || '').trim().toLowerCase()
}

function getLaunchAction(game) {
    const platform = platformOf(game)
    const policy = platforms.get(platform)
    if (policy?.getAction) {
        return policy.getAction(game)
    }
    if (policy && platform !== 'gog') {
        return { type: 'shortcut', platform }
    }
    return { type: 'executable', target: game.gamePath }
}

async function sendProtocolRequest(uri, platform, options) {
    if (!isAllowedProtocol(uri)) {
        return 'invalid'
    }

    try {
        const getApplication = options.getApplicationForProtocol ||
            (target => require('electron').app.getApplicationInfoForProtocol(target))
        const { path: executable } = await getApplication(uri)
        if (!resolveVendorTarget(platform, executable, options)) {
            return 'launcher-not-found'
        }
    } catch {
        return 'launcher-not-found'
    }

    try {
        const openExternal = options.openExternal || (target => require('electron').shell.openExternal(target))
        await openExternal(uri)
        return 'requested'
    } catch {
        return 'error'
    }
}

async function startExecutable(file, args, status, options) {
    return await spawnExecutable(file, args, options.spawn) ? status : 'error'
}

async function launchInstalledGame(game, executable, options) {
    const platform = platformOf(game)
    const policy = platforms.get(platform)
    const action = getLaunchAction(game)
    if (action.type === 'invalid') {
        return 'invalid'
    }
    if (action.type === 'protocol') {
        const status = await sendProtocolRequest(action.target, platform, options)
        if (status !== 'launcher-not-found') {
            return status
        }
    }
    if (action.type === 'minecraft-launcher') {
        return path.basename(executable).toLowerCase() === 'minecraftlauncher.exe'
            ? startExecutable(executable, [], 'launcher-opened', options)
            : 'invalid'
    }

    const shortcut = await findGameShortcut(game, platform, options, policy.getArgs, policy.getUri)
    if (shortcut?.target) {
        return startExecutable(shortcut.target, shortcut.args,
            policy.manualPlay ? 'launcher-opened' : 'requested', options)
    }
    if (shortcut?.uri) {
        const status = await sendProtocolRequest(shortcut.uri, platform, options)
        if (status !== 'launcher-not-found') {
            return status
        }
    }

    if (platform === 'gog') {
        return startExecutable(executable, [], 'process-started', options)
    }

    const extraPaths = policy.getPaths ? await policy.getPaths(game, options.environment) : []
    const vendor = await findVendorLauncher(platform, options, extraPaths)
    if (vendor) {
        return startExecutable(vendor, [], 'launcher-opened', options)
    }
    return 'launcher-not-found'
}

function requiresKnownPlatform(file) {
    const basename = path.basename(file).toLowerCase()
    return /^(?:gta5(?:_enhanced)?|playgtav|gtavlauncher|valorant(?:-win64-shipping)?|leagueclient|league of legends|minecraftlauncher)\.exe$/.test(basename) ||
        /\\(?:steamapps|riot games|epic games|rockstar games|ubisoft game launcher|battle\.net)\\/i.test(file)
}

async function launchGame(game, options = {}) {
    if (!isExecutablePath(game?.gamePath)) {
        return 'invalid'
    }

    const gamePath = normalizeGamePath(game.gamePath)
    const findLocalGames = options.findLocalGames || (() => require('./scanner.cjs').scanGames('quick'))
    const installed = (await findLocalGames(gamePath)).filter(entry =>
        platforms.has(platformOf(entry)) && normalizeGamePath(entry.gamePath) === gamePath
    )
    // Storefronts start publisher launchers themselves. Prefer the install tied to the executable.
    const local = installed.find(entry => storefronts.includes(platformOf(entry))) ||
        installed.find(entry => platformOf(entry) === platformOf(game)) || installed[0]
    if (local) {
        const executable = resolveExecutable(local.gamePath, options)
        return executable ? launchInstalledGame(local, executable, options) : 'files-missing'
    }

    const platform = platformOf(game)
    if ((platform && platform !== 'manual' && platform !== 'unknown') ||
        requiresKnownPlatform(gamePath)) {
        return 'not-installed'
    }
    if (!options.isApproved?.(gamePath)) {
        return 'approval-required'
    }

    const executable = resolveExecutable(game.gamePath, options)
    if (!executable) {
        return 'files-missing'
    }
    if (normalizeGamePath(executable) !== gamePath || requiresKnownPlatform(executable)) {
        return 'invalid'
    }
    return startExecutable(executable, [], 'process-started', options)
}

module.exports = {
    launchGame, getLaunchAction, isAllowedProtocol, isValidEpicLaunchTarget,
    isVendorLauncherTarget, findGameShortcut
}

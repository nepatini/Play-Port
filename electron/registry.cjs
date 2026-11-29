const {
    detectGame,
    isExcludedGameRecord,
    isExcludedPath
} = require('./scanners/gameDetector.cjs')
const {
    createGame,
    findExecutablesAsync,
    getRegistryExecutable,
    getRegistryValue,
    throwIfAborted
} = require('./scanners/utils.cjs')
const {
    parseRegistryOutput,
    readRegistryEntries
} = require('./registryReader.cjs')

const uninstallRegistryKeys = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
]

const excludedProgramPatterns = [
    /\b(driver|drivers|runtime|redistributable|hotfix|security update|service pack)\b/i,
    /\b(windows|microsoft visual c\+\+|directx|\.net framework|anti[- ]?cheat)\b/i,
    /\b(chrome|firefox|edge|browser|discord|zoom|office|adobe reader|notepad\+\+)\b/i,
    /\b(mysql|mariadb|postgresql|xampp|visual studio|windows sdk|git|java|python)\b/i
]

const gamePublisherPatterns = [
    /\b(ubisoft|electronic arts|ea games|blizzard|activision|rockstar|take-two|2k games)\b/i,
    /\b(bethesda|bandai namco|capcom|sega|square enix|cd projekt|warner bros)\b/i,
    /\b(valve|riot games|epic games|gog|paradox|devolver|supergiant|focus entertainment)\b/i
]

function isExcludedProgram(
    name,
    publisher,
    installDirectory = '',
    entry = null
) {
    const systemComponent = getRegistryValue(
        entry || { values: {} },
        ['SystemComponent']
    )
    const releaseType = getRegistryValue(
        entry || { values: {} },
        ['ReleaseType']
    )

    if (
        isExcludedGameRecord({ name }) ||
        /^(?:1|0x1)$/i.test(systemComponent) ||
        /^update$/i.test(releaseType)
    ) {
        return true
    }

    const details = `${name} ${publisher} ${installDirectory}`
    return excludedProgramPatterns.some(pattern => pattern.test(details))
}

function hasGamePublisher(publisher) {
    return gamePublisherPatterns.some(pattern => pattern.test(publisher))
}

function hasGameInstallPath(installDirectory) {
    return /(?:^|[\\/])(?:games?|steamapps|gog galaxy)(?:[\\/]|$)/i
        .test(installDirectory)
}

async function scanRegistryEntries(entries, signal, detectorOptions = {}) {
    const games = []

    for (const entry of entries) {
        throwIfAborted(signal)

        const name = getRegistryValue(entry, ['DisplayName'])
        const publisher = getRegistryValue(entry, ['Publisher'])
        const installDirectory = getRegistryValue(entry, [
            'InstallLocation',
            'Install Dir',
            'InstallDir'
        ])

        if (
            !name ||
            isExcludedProgram(name, publisher, installDirectory, entry) ||
            (!hasGamePublisher(publisher) &&
                !hasGameInstallPath(installDirectory))
        ) {
            continue
        }

        const displayIcon = getRegistryValue(entry, ['DisplayIcon'])
        const registeredExecutable = await getRegistryExecutable(
            displayIcon,
            installDirectory
        )
        const executableCandidates = registeredExecutable
            ? [registeredExecutable]
            : installDirectory
                ? await findExecutablesAsync(installDirectory, 3)
                : []

        for (const gamePath of executableCandidates) {
            if (isExcludedPath(gamePath)) {
                continue
            }

            const detection = await detectGame({
                name,
                gamePath,
                registry: { name, publisher }
            }, detectorOptions)

            if (detection.isGame) {
                games.push(createGame(name, gamePath, 'Unknown'))
                break
            }
        }
    }

    return games
}

async function scan(options = {}) {
    throwIfAborted(options.signal)
    const entries = await readRegistryEntries(uninstallRegistryKeys)
    return scanRegistryEntries(entries, options.signal)
}

module.exports = {
    scan,
    parseRegistryOutput,
    scanRegistryEntries,
    readRegistryEntries
}

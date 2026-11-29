const { execFile } = require('child_process')
const fs = require('fs')
const path = require('path')

const excludedFileNames = new Set([
    'perror',
    'replace',
    'sst_dump',
    'desetup2',
    'fsynonym',
    'limits',
    'loader',
    'malias',
    'mbxmaint',
    'mbxmaint_ui',
    'mercury',
    'mysqld',
    'mariadbd',
    'postgres',
    'pg_ctl',
    'pg_dump',
    'git',
    'java',
    'javac',
    'python',
    'pythonw',
    'node',
    'code',
    'devenv',
    'msbuild',
    'vstest.console',
    'sqlservr',
    'xampp-control'
])

const excludedPathParts = [
    /^mysql(?: server)?(?: \d|$)/i,
    /^mariadb(?: \d|$)/i,
    /^postgres(?:ql)?(?: \d|$)/i,
    /^xampp$/i,
    /^microsoft office(?: \d|$)/i,
    /^office\d+$/i,
    /^(?:microsoft )?visual studio(?: \d|$)/i,
    /^windows kits$/i,
    /^windows sdk(?: \d|$)/i,
    /^git$/i,
    /^git for windows$/i,
    /^java(?: runtime| se| development kit| jre| jdk)?(?: \d|$)/i,
    /^python(?:\s*\d|$)/i,
    /^node_modules$/i,
    /^microsoft sql server(?: \d|$)/i,
    /^common files$/i,
    /^drivers?$/i,
    /^server tools$/i,
    /^system volume information$/i,
    /^\$recycle\.bin$/i,
    /^windows$/i,
    /^windowsapps$/i,
    /^system32$/i,
    /^syswow64$/i,
    /^winsxs$/i,
    /^driverstore$/i
]

const gamePublisherPatterns = [
    /\b(ubisoft|electronic arts|ea games|blizzard|activision|rockstar|take-two|2k games)\b/i,
    /\b(bethesda|bandai namco|capcom|sega|square enix|cd projekt|warner bros)\b/i,
    /\b(valve|riot games|epic games|gog|paradox|devolver|supergiant|focus entertainment)\b/i
]

const nonGameMetadataPatterns = [
    /\b(database|server|driver|installer|uninstaller|update|updater|runtime|redistributable|sdk|compiler|development kit)\b/i,
    /\b(mysql|mariadb|postgresql|xampp|visual studio|windows sdk|microsoft office|python|java)\b/i
]

const excludedGameRecordPatterns = [
    /\bprerequisites?\b/i,
    /\bredistributables?\b/i,
    /\bruntime(?:\s+components?)?\b/i,
    /\bsdk\b/i,
    /\bdrivers\b|\b(?:device|display|graphics|audio|chipset|printer|network)\s+driver\b/i,
    /\blauncher(?:\s+(?:components?|prerequisites?|runtime))?\b/i,
    /\bupdates?\b/i,
    /\buninstall(?:ers?|ation)\b/i
]

const minimumEvidenceScore = 3
const metadataCache = new Map()

function normalizeName(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function hasMeaningfulName(value) {
    const normalized = normalizeName(value)
    return normalized.length >= 4 &&
        !['game', 'gameclient', 'launcher', 'client', 'server', 'main'].includes(normalized)
}

function namesMatch(first, second) {
    const left = normalizeName(first)
    const right = normalizeName(second)

    return hasMeaningfulName(left) &&
        hasMeaningfulName(right) &&
        (left === right || left.startsWith(right) || right.startsWith(left))
}

function isExcludedPath(gamePath) {
    const fileName = path.basename(gamePath, path.extname(gamePath)).toLowerCase()

    if (excludedFileNames.has(fileName)) {
        return true
    }

    return gamePath.split(/[\\/]+/).some(part =>
        excludedPathParts.some(pattern => pattern.test(part))
    )
}

function isExcludedGameRecord(game) {
    const details = `${game.name || ''} ${path.basename(game.gamePath || '')}`
    return excludedGameRecordPatterns.some(pattern => pattern.test(details))
}

function readExecutableMetadata(gamePath) {
    if (process.platform !== 'win32') {
        return Promise.resolve({})
    }

    const cacheKey = path.resolve(gamePath).toLowerCase()
    if (metadataCache.has(cacheKey)) {
        return metadataCache.get(cacheKey)
    }

    const result = new Promise(resolve => {
        const command = [
            '$version = (Get-Item -LiteralPath $env:PLAYPORT_SCAN_PATH).VersionInfo',
            '$version | Select-Object ProductName, FileDescription, CompanyName, OriginalFilename | ConvertTo-Json -Compress'
        ].join('; ')

        execFile(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', command],
            {
                encoding: 'utf8',
                windowsHide: true,
                timeout: 5000,
                env: {
                    ...process.env,
                    PLAYPORT_SCAN_PATH: gamePath
                }
            },
            (error, stdout) => {
                if (error || !stdout.trim()) {
                    resolve({})
                    return
                }

                try {
                    resolve(JSON.parse(stdout))
                } catch {
                    resolve({})
                }
            }
        )
    })

    metadataCache.set(cacheKey, result)
    return result
}

async function pathExists(targetPath) {
    try {
        await fs.promises.access(targetPath)
        return true
    } catch {
        return false
    }
}

async function findGameStructure(gamePath) {
    const executableName = path.basename(gamePath, path.extname(gamePath))
    const executableDirectory = path.dirname(gamePath)
    let hasEngineFiles = false
    let hasGameData = false
    const children = await fs.promises.readdir(executableDirectory, {
        withFileTypes: true
    }).catch(() => [])
    const hasGameAssets = children.some(child =>
        child.isFile() &&
        /\.(?:pak|assets|pck|bundle|obb|bank|wem)$/i.test(child.name)
    )

    const unityDataPath = path.join(
        executableDirectory,
        `${executableName}_Data`
    )
    if (await pathExists(unityDataPath)) {
        hasEngineFiles = await pathExists(
            path.join(executableDirectory, 'UnityPlayer.dll')
        )
        hasGameData = true
    }

    let currentDirectory = executableDirectory
    for (let depth = 0; depth < 4; depth += 1) {
        const hasUnrealContent = await pathExists(
            path.join(currentDirectory, 'Content', 'Paks')
        )
        const hasUnrealEngine = await pathExists(
            path.join(currentDirectory, 'Engine', 'Binaries', 'Win64')
        )

        if (hasUnrealContent && hasUnrealEngine) {
            hasEngineFiles = true
            hasGameData = true
            break
        }

        const parentDirectory = path.dirname(currentDirectory)
        if (parentDirectory === currentDirectory) {
            break
        }
        currentDirectory = parentDirectory
    }

    return { hasEngineFiles, hasGameData, hasGameAssets }
}

function getRegistryEvidence(registry) {
    if (!registry || !registry.name || !registry.publisher) {
        return { score: 0, name: '' }
    }

    const isKnownGamePublisher = gamePublisherPatterns.some(pattern =>
        pattern.test(registry.publisher)
    )

    return {
        score: isKnownGamePublisher ? 2 : 0,
        name: registry.name
    }
}

async function detectGame(candidate, options = {}) {
    const gamePath = candidate && candidate.gamePath
    if (!gamePath || path.extname(gamePath).toLowerCase() !== '.exe') {
        return { isGame: false, score: 0, signals: [] }
    }

    if (isExcludedPath(gamePath)) {
        return { isGame: false, score: 0, signals: ['excluded-path'] }
    }

    const executableName = path.basename(gamePath, path.extname(gamePath))
    const parentName = path.basename(path.dirname(gamePath))
    const candidateName = candidate.name || executableName
    const folderMatchesExecutable = namesMatch(executableName, parentName)
    const structure = await findGameStructure(gamePath)
    const registry = getRegistryEvidence(candidate.registry)
    const signals = []
    let score = 0

    if (folderMatchesExecutable) {
        score += 1
        signals.push('executable-folder-name-match')
    }
    if (structure.hasEngineFiles) {
        score += 2
        signals.push('game-engine-files')
    }
    if (structure.hasGameData) {
        score += 1
        signals.push('game-data-structure')
    }
    if (structure.hasGameAssets) {
        score += 1
        signals.push('game-asset-files')
    }
    if (registry.score) {
        score += registry.score
        signals.push('registered-game-publisher')
    }

    const shouldReadMetadata = structure.hasGameAssets || registry.score > 0
    const metadata = options.metadata ||
        (shouldReadMetadata
            ? await (options.readMetadata || readExecutableMetadata)(gamePath)
            : {})
    const productName = metadata.ProductName || metadata.productName || ''
    const description = metadata.FileDescription ||
        metadata.fileDescription ||
        ''
    const companyName = metadata.CompanyName || metadata.companyName || ''
    const metadataText = `${productName} ${description} ${companyName}`

    if (nonGameMetadataPatterns.some(pattern => pattern.test(metadataText))) {
        return { isGame: false, score: 0, signals: ['non-game-metadata'] }
    }

    const metadataNameMatches = namesMatch(productName, candidateName) ||
        namesMatch(description, candidateName) ||
        namesMatch(productName, parentName) ||
        namesMatch(description, parentName)

    if (metadataNameMatches) {
        score += 2
        signals.push('game-metadata-name-match')
    }

    const registryNameMatches = namesMatch(registry.name, candidateName) ||
        namesMatch(registry.name, parentName)
    if (registryNameMatches && registry.score) {
        score += 1
        signals.push('registry-name-match')
    }

    const hasIndependentGameEvidence = structure.hasEngineFiles ||
        (metadataNameMatches &&
            (folderMatchesExecutable ||
                structure.hasGameAssets ||
                registry.score > 0))

    return {
        isGame: score >= minimumEvidenceScore && hasIndependentGameEvidence,
        score,
        signals
    }
}

module.exports = {
    detectGame,
    isExcludedGameRecord,
    isExcludedPath,
    readExecutableMetadata
}

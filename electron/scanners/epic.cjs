const fs = require('fs')
const path = require('path')
const { createGame, throwIfAborted } = require('./utils.cjs')

function getManifestDirectory() {
    return path.join(
        process.env.ProgramData || 'C:\\ProgramData',
        'Epic',
        'EpicGamesLauncher',
        'Data',
        'Manifests'
    )
}

async function readManifest(manifestPath, file) {
    return JSON.parse(await fs.promises.readFile(
        path.join(manifestPath, file),
        'utf8'
    ))
}

async function scanManifest(manifestPath, file) {
    const data = await readManifest(manifestPath, file)

    if (
        !data.DisplayName ||
        !data.InstallLocation ||
        !data.LaunchExecutable ||
        data.bIsIncompleteInstall
    ) {
        return null
    }

    if (typeof data.InstallLocation !== 'string' || typeof data.LaunchExecutable !== 'string' ||
        !path.isAbsolute(data.InstallLocation) || path.isAbsolute(data.LaunchExecutable)) {
        return null
    }

    const gamePath = path.resolve(data.InstallLocation, data.LaunchExecutable)
    const relative = path.relative(data.InstallLocation, gamePath)
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        return null
    }

    try {
        if (!(await fs.promises.stat(gamePath)).isFile()) {
            return null
        }
    } catch {
        return null
    }

    const appId = data.AppName || path.basename(file, '.item')
    const launchTarget = getEpicLaunchTarget(data)

    return createGame(data.DisplayName, gamePath, 'Epic Games', appId, {
        launchTarget: launchTarget || gamePath,
        launchType: launchTarget ? 'epic' : 'platform'
    })
}

function getEpicLaunchTarget(manifest) {
    const identifiers = [
        manifest.Namespace,
        manifest.CatalogItemId,
        manifest.ArtifactId
    ]

    if (identifiers.some(value =>
        typeof value !== 'string' ||
        !/^[A-Za-z0-9._-]+$/.test(value)
    )) {
        return null
    }

    const appPath = identifiers.map(encodeURIComponent).join('%3A')
    return `com.epicgames.launcher://apps/${appPath}?action=launch&silent=true`
}

async function getManifestFiles(folderPath) {
    const directories = [folderPath, path.join(folderPath, '.egstore')]
    const files = []

    for (const directory of directories) {
        try {
            const entries = await fs.promises.readdir(directory, {
                withFileTypes: true
            })
            files.push(...entries
                .filter(entry => entry.isFile() && entry.name.endsWith('.item'))
                .map(entry => ({ directory, name: entry.name })))
        } catch (error) {
            if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) {
                console.warn(`Could not inspect Epic folder "${directory}":`, error)
            }
        }
    }

    return files
}

async function getLibraryFolders() {
    const manifestPath = getManifestDirectory()
    const folders = new Set()

    try {
        for (const file of await fs.promises.readdir(manifestPath)) {
            if (!file.endsWith('.item')) {
                continue
            }

            try {
                const data = await readManifest(manifestPath, file)
                if (
                    data.DisplayName &&
                    data.InstallLocation &&
                    data.LaunchExecutable &&
                    !data.bIsIncompleteInstall
                ) {
                    folders.add(data.InstallLocation)
                }
            } catch (error) {
                console.warn(`Could not read Epic manifest "${file}":`, error)
            }
        }
    } catch (error) {
        if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
            console.warn('Could not inspect Epic manifests:', error)
        }
    }

    return [...folders]
}

async function scan(options = {}) {
    const games = []
    const signal = options.signal
    const manifestPath = getManifestDirectory()

    throwIfAborted(signal)

    const manifests = new Map()
    try {
        for (const file of await fs.promises.readdir(manifestPath)) {
            if (file.endsWith('.item')) {
                manifests.set(path.join(manifestPath, file), {
                    directory: manifestPath,
                    name: file
                })
            }
        }
    } catch (error) {
        if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
            console.warn('Could not inspect Epic manifests:', error)
        }
    }

    for (const libraryFolder of options.libraryFolders || []) {
        throwIfAborted(signal)
        let candidateFolders = [libraryFolder]

        try {
            const entries = await fs.promises.readdir(libraryFolder, {
                withFileTypes: true
            })
            candidateFolders = candidateFolders.concat(entries
                .filter(entry => entry.isDirectory())
                .map(entry => path.join(libraryFolder, entry.name)))
        } catch (error) {
            if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) {
                console.warn(`Could not inspect Epic library "${libraryFolder}":`, error)
            }
        }

        for (const candidateFolder of candidateFolders) {
            for (const file of await getManifestFiles(candidateFolder)) {
                manifests.set(path.join(file.directory, file.name), file)
            }
        }
    }

    for (const manifest of manifests.values()) {
        throwIfAborted(signal)

        try {
            const game = await scanManifest(manifest.directory, manifest.name)
            if (game) {
                games.push(game)
            }
        } catch (error) {
            console.warn(`Could not read Epic manifest "${manifest.name}":`, error)
        }
    }

    return games
}

module.exports = { scan, getLibraryFolders, getEpicLaunchTarget }

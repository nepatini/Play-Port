const fs = require('node:fs')
const path = require('node:path')
const { resolveVendorTarget } = require('./vendor.cjs')

function getShortcutDirectories(environment = process.env) {
    const locations = [
        [environment.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'],
        [environment.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'],
        [environment.USERPROFILE, 'Desktop'],
        [environment.PUBLIC, 'Desktop']
    ]

    return locations.filter(([root]) => root).map(parts => path.join(...parts))
}

function normalizeShortcutName(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

function shortcutMatchesGame(shortcutName, game) {
    const shortcut = normalizeShortcutName(shortcutName)
    const names = [game.name, game.appId].map(normalizeShortcutName).filter(Boolean)
    return names.some(name => [name, 'play' + name, 'launch' + name].includes(shortcut))
}

async function findGameShortcut(game, platform, options, getArgs, getUri) {
    const directories = options.shortcutDirectories || getShortcutDirectories(options.environment)
    const pending = directories.map(folder => ({ folder, depth: 0 }))
    const readDirectory = options.readDirectory ||
        (folder => fs.promises.readdir(folder, { withFileTypes: true }))
    const readLink = options.readShortcutLink ||
        (entry => require('electron').shell.readShortcutLink(entry))
    const readText = options.readShortcutText || (async entry => {
        if ((await fs.promises.stat(entry)).size > 8192) {
            return ''
        }
        return fs.promises.readFile(entry, 'utf8')
    })

    while (pending.length > 0) {
        const { folder, depth } = pending.pop()
        let entries
        try {
            entries = await readDirectory(folder)
        } catch {
            continue
        }

        for (const entry of entries) {
            const entryPath = path.join(folder, entry.name)
            if (entry.isDirectory() && !entry.isSymbolicLink() && depth < 4) {
                pending.push({ folder: entryPath, depth: depth + 1 })
                continue
            }

            const extension = path.extname(entry.name)
            if (!entry.isFile() || !shortcutMatchesGame(path.basename(entry.name, extension), game)) {
                continue
            }

            try {
                if (getArgs && extension.toLowerCase() === '.lnk') {
                    const link = readLink(entryPath)
                    const args = getArgs(link.args || '', game)
                    const target = args && resolveVendorTarget(platform, link.target, options)
                    if (target) {
                        return { target, args }
                    }
                } else if (getUri && extension.toLowerCase() === '.url') {
                    const content = await readText(entryPath)
                    const uri = /^URL=([^\r\n]+)$/im.exec(content)?.[1]
                    if (uri && getUri(uri, game)) {
                        return { uri }
                    }
                }
            } catch {
                continue
            }
        }
    }

    return null
}

module.exports = { findGameShortcut }

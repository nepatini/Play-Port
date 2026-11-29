const path = require('node:path').win32
const { isExecutablePath } = require('./executable.cjs')

function getGalaxyShortcutArgs(args, game) {
    const match = /^\/command=runGame\s+\/gameId=(\d+)\s+\/path="([^"]+)"$/i.exec(args.trim())
    if (!match || match[1] !== game.appId ||
        !isExecutablePath(path.join(match[2], 'game.exe'))) {
        return null
    }

    const relative = path.relative(match[2], game.gamePath)
    if (!relative || path.isAbsolute(relative) || relative.startsWith('..\\')) {
        return null
    }

    return ['/command=runGame', '/gameId=' + match[1], '/path=' + path.normalize(match[2])]
}

module.exports = { getGalaxyShortcutArgs }

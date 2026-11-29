const path = require('node:path').win32

function getMinecraftLaunchAction(game) {
    if (path.basename(game.gamePath || '').toLowerCase() !== 'minecraftlauncher.exe') {
        return { type: 'invalid' }
    }

    return { type: 'minecraft-launcher', target: game.gamePath }
}

module.exports = { getMinecraftLaunchAction }

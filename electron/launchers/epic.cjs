const { isValidEpicLaunchTarget } = require('./protocols.cjs')

function getEpicLaunchAction(game) {
    if (game.launchType === 'epic') {
        return isValidEpicLaunchTarget(game.launchTarget)
            ? { type: 'protocol', target: game.launchTarget }
            : { type: 'invalid' }
    }
    return { type: 'shortcut', platform: 'epic games' }
}

module.exports = { getEpicLaunchAction }

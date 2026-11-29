function getSteamLaunchAction(game) {
    if (game.launchType === 'steam' && /^[1-9]\d{0,9}$/.test(game.appId || '')) {
        return { type: 'protocol', target: 'steam://rungameid/' + game.appId }
    }
    return { type: 'shortcut', platform: 'steam' }
}

module.exports = { getSteamLaunchAction }

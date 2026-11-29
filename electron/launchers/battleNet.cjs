function getBattleNetShortcutArgs(args, game) {
    const match = /^--exec="launch ([a-z\d]+)"$/i.exec(args.trim())
    return match && match[1].toLowerCase() === game.appId?.toLowerCase()
        ? ['--exec=launch ' + match[1]]
        : null
}

module.exports = { getBattleNetShortcutArgs }

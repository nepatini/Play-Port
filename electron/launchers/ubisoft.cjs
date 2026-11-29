function getUbisoftShortcutArgs(args, game) {
    const match = /^uplay:\/\/launch\/([1-9]\d*)\/0$/i.exec(args.trim())
    return match && match[1] === game.appId ? [match[0]] : null
}

module.exports = { getUbisoftShortcutArgs }

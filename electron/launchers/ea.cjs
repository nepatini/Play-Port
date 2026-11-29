function getEaShortcutArgs(args, game) {
    const match = /^origin2:\/\/game\/launch\/\?offerIds=([a-z\d_:-]+)$/i.exec(args.trim())
    return match && match[1] === game.appId ? [match[0]] : null
}

module.exports = { getEaShortcutArgs }

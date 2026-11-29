function getRockstarShortcutArgs(args, game) {
    const id = game.appId
    const match = /^(-sc:game=|-minmodeApp=)([a-z\d_-]+)$/i.exec(args.trim())
    return match && typeof id === 'string' && match[2].toLowerCase() === id.toLowerCase()
        ? [match[0]]
        : null
}

module.exports = { getRockstarShortcutArgs }

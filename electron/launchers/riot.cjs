const fs = require('node:fs')
const path = require('node:path')
const { normalizeGamePath } = require('../gameUtils.cjs')

async function getRiotClientPaths(game, environment = process.env) {
    const config = path.join(environment.ProgramData || 'C:\\ProgramData',
        'Riot Games', 'RiotClientInstalls.json')
    try {
        const data = JSON.parse(await fs.promises.readFile(config, 'utf8'))
        const installedGame = normalizeGamePath(game.gamePath)
        const associatedClients = Object.entries(data.associated_client || {})
            .filter(([folder]) => installedGame.startsWith(normalizeGamePath(folder).replace(/\\$/, '') + '\\'))
            .map(([, client]) => client)
        return [...associatedClients, data.riot_client_live].filter(value => typeof value === 'string')
    } catch {
        return []
    }
}

function getRiotShortcutArgs(args, game) {
    const product = game.appId
    if (product !== 'valorant' && product !== 'league_of_legends') {
        return null
    }

    const productArg = '--launch-product=' + product
    const patchlineArg = '--launch-patchline=live'
    const flags = args.trim().split(/\s+/)
    return flags.length === 2 && flags.includes(productArg) && flags.includes(patchlineArg)
        ? flags
        : null
}

module.exports = { getRiotClientPaths, getRiotShortcutArgs }

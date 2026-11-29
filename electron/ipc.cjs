const { ipcMain } = require('electron')
const database = require('./database.cjs')
const scanner = require('./scanner.cjs')
const launcher = require('./launcher.cjs')

const activeScans = new Map()
let generatedScanId = 0

function registerIpcHandlers() {
    ipcMain.handle('getGames', (event, clientId) => {
        return database.getGames(clientId)
    })

    ipcMain.handle(
        'addGame',
        (event, name, gamePath, clientId, metadata) => {
            return database.addGame(name, gamePath, clientId, metadata)
        }
    )

    ipcMain.handle('deleteGame', (event, gameId, clientId) => {
        return database.deleteGame(gameId, clientId)
    })

    ipcMain.handle('scanGames', (event, mode = 'quick', scanId) => {
        const requestId = typeof scanId === 'string' && scanId
            ? scanId
            : `scan-${++generatedScanId}`

        if (activeScans.size > 0) {
            throw new Error('A game scan is already running')
        }

        const controller = new AbortController()
        activeScans.set(requestId, controller)

        return scanner.scanGames(mode, {
            signal: controller.signal
        }).finally(() => {
            activeScans.delete(requestId)
        })
    })

    ipcMain.handle('cancelScanGames', (event, scanId) => {
        const controller = activeScans.get(scanId)

        if (!controller) {
            return false
        }

        controller.abort()
        return true
    })

    ipcMain.handle('playGame', (event, gameId, clientId) => {
        const game = database.getGame(gameId, clientId)

        if (!game) {
            return 'notfound'
        }

        return launcher.launchGame(game)
    })
}

module.exports = { registerIpcHandlers }

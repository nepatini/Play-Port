const { ipcMain } = require('electron')
const { requestApi } = require('./api.cjs')
const scanner = require('./scanner.cjs')
const launcher = require('./launcher.cjs')

const activeScans = new Map()
let generatedScanId = 0

function registerIpcHandlers(webContents) {
    function handle(channel, handler) {
        ipcMain.handle(channel, (event, ...args) => {
            if (event.sender !== webContents || event.senderFrame !== webContents.mainFrame) {
                throw new Error('Untrusted IPC sender')
            }
            return handler(...args)
        })
    }

    handle('requestApi', requestApi)
    handle('scanGames', (mode = 'quick', scanId) => {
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

    handle('cancelScanGames', scanId => {
        const controller = activeScans.get(scanId)

        if (!controller) {
            return false
        }

        controller.abort()
        return true
    })

    handle('playGame', async (gameId, token) => {
        const response = await requestApi('getGames', { token })
        if (response.status !== 200 || !Array.isArray(response.data)) {
            return response
        }

        const game = response.data.find(entry => entry.id === gameId)
        if (!game) {
            return { status: 404, data: { message: 'Game not found' } }
        }

        return { status: 200, data: await launcher.launchGame(game) }
    })
}

module.exports = { registerIpcHandlers }

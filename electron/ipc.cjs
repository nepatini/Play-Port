const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const { requestApi } = require('./api.cjs')
const scanner = require('./scanner.cjs')
const launcher = require('./launcher.cjs')
const { createManualApprovals } = require('./launchers/manual.cjs')

const activeScans = new Map()
let generatedScanId = 0

function registerIpcHandlers(webContents) {
    const window = BrowserWindow.fromWebContents(webContents)
    const approvals = createManualApprovals(app.getPath('userData'))
    let verifiedLibraries = []

    async function chooseExecutable(expectedPath) {
        const selection = await dialog.showOpenDialog(window, {
            title: expectedPath ? 'Select the matching local game executable' : 'Select a local game executable',
            properties: ['openFile'],
            filters: [{ name: 'Windows executable', extensions: ['exe'] }]
        })
        if (selection.canceled) {
            return null
        }

        const executable = approvals.approve(selection.filePaths[0], expectedPath)
        if (!executable) {
            throw new Error('Select a valid local game executable matching the library entry.')
        }
        return executable
    }

    function handle(channel, handler) {
        ipcMain.handle(channel, (event, ...args) => {
            if (event.sender !== webContents || event.senderFrame !== webContents.mainFrame) {
                throw new Error('Untrusted IPC sender')
            }
            return handler(...args)
        })
    }

    handle('requestApi', requestApi)
    handle('chooseExecutable', () => chooseExecutable())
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
            signal: controller.signal,
            onLibraries: libraries => {
                verifiedLibraries = libraries
            }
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
        const response = await requestApi('getGame', { token, gameId })
        if (response.status !== 200) {
            return response
        }
        const game = response.data
        if (game?.id !== gameId || typeof game.gamePath !== 'string') {
            return { status: 502, data: { message: 'Unexpected game library response' } }
        }

        const options = {
            findLocalGames: () => scanner.scanGamesForLaunch(verifiedLibraries),
            isApproved: approvals.isApproved
        }
        let status = await launcher.launchGame(game, options)
        if (status === 'approval-required' && await chooseExecutable(game.gamePath)) {
            const current = await requestApi('getGame', { token, gameId })
            if (current.status !== 200) {
                return current
            }
            if (current.data?.gamePath !== game.gamePath) {
                return { status: 409, data: { message: 'Game path changed. Try again.' } }
            }
            status = await launcher.launchGame(current.data, options)
        }
        return { status: 200, data: status }
    })
}

module.exports = { registerIpcHandlers }

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
    requestApi: (operation, options) =>
        ipcRenderer.invoke('requestApi', operation, options),

    scanGames: (mode, scanId) =>
        ipcRenderer.invoke('scanGames', mode, scanId),

    cancelScanGames: (scanId) =>
        ipcRenderer.invoke('cancelScanGames', scanId),

    playGame: (gameId, token) =>
        ipcRenderer.invoke('playGame', gameId, token)
})

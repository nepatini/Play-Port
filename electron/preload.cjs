const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
    requestApi: (operation, options) =>
        ipcRenderer.invoke('requestApi', operation, options),

    chooseExecutable: () => ipcRenderer.invoke('chooseExecutable'),

    scanGames: (mode, scanId) =>
        ipcRenderer.invoke('scanGames', mode, scanId),

    cancelScanGames: (scanId) =>
        ipcRenderer.invoke('cancelScanGames', scanId),

    playGame: (gameId, token) =>
        ipcRenderer.invoke('playGame', gameId, token)
})

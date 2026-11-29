const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
    getGames: (clientId) =>
        ipcRenderer.invoke('getGames', clientId),

    addGame: (name, gamePath, clientId, metadata) =>
        ipcRenderer.invoke('addGame', name, gamePath, clientId, metadata),

    deleteGame: (gameId, clientId) =>
        ipcRenderer.invoke('deleteGame', gameId, clientId),

    scanGames: (mode, scanId) =>
        ipcRenderer.invoke('scanGames', mode, scanId),

    cancelScanGames: (scanId) =>
        ipcRenderer.invoke('cancelScanGames', scanId),

    playGame: (gameId, clientId) =>
        ipcRenderer.invoke('playGame', gameId, clientId)
})
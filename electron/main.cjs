const { app } = require('electron')
const { createWindow } = require('./window.cjs')
const { registerIpcHandlers } = require('./ipc.cjs')

app.whenReady().then(() => {
    registerIpcHandlers()
    createWindow()
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

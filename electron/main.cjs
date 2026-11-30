const { app } = require('electron')
const { createWindow } = require('./window.cjs')
const { registerIpcHandlers } = require('./ipc.cjs')

require('dotenv').config({ quiet: true })

if (process.env.PLAYPORT_BENCHMARK_USER_DATA_DIR) {
    app.setPath('userData', process.env.PLAYPORT_BENCHMARK_USER_DATA_DIR)
}

app.whenReady().then(() => {
    const window = createWindow()
    registerIpcHandlers(window.webContents)
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

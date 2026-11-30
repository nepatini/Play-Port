const { BrowserWindow } = require('electron')
const path = require('path')

function createWindow() {
    const window = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    })

    window.webContents.on('will-navigate', event => event.preventDefault())
    window.webContents.on('will-redirect', event => event.preventDefault())
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

    if (process.argv.includes('--dev')) {
        void window.loadURL('http://localhost:5173')
    } else if (process.env.PLAYPORT_BENCHMARK === 'true') {
        void window.loadFile(
            path.join(__dirname, '..', 'dist', 'index.html'),
            { query: { benchmark: '1' } }
        )
    } else {
        void window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
    }
    return window
}

module.exports = { createWindow }

const { BrowserWindow } = require('electron')
const path = require('path')

function createWindow() {
    const window = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false
        }
    })

    window.loadURL('http://localhost:5173').catch(() => {
        window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
    })
}

module.exports = { createWindow }

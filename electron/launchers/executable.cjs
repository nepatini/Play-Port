const fs = require('node:fs')
const path = require('node:path').win32
const { spawn } = require('node:child_process')

function hasControlCharacter(value) {
    return [...value].some(character => character.charCodeAt(0) < 32)
}

function isExecutablePath(file) {
    return typeof file === 'string' &&
        /^[a-z]:[\\/][^:*?"<>|]+\.exe$/i.test(file) &&
        !hasControlCharacter(file) &&
        !file.split(/[\\/]/).slice(1).some(segment => /[. ]$/.test(segment))
}

function isWindowsFile(file, environment) {
    const root = environment.WINDIR || environment.SystemRoot || 'C:\\Windows'
    const relative = path.relative(root, file)
    return !relative || (!path.isAbsolute(relative) && !relative.startsWith('..\\'))
}

function resolveExecutable(file, options = {}) {
    const environment = options.environment || process.env
    if (!isExecutablePath(file) || isWindowsFile(file, environment)) {
        return null
    }

    try {
        const realpath = options.realpath || fs.realpathSync.native
        const fileExists = options.fileExists || (target => fs.statSync(target).isFile())
        const resolved = realpath(file)
        return isExecutablePath(resolved) && !isWindowsFile(resolved, environment) &&
            fileExists(resolved) ? resolved : null
    } catch {
        return null
    }
}

function spawnExecutable(file, args = [], spawnProcess = spawn) {
    return new Promise(resolve => {
        try {
            const child = spawnProcess(file, args, {
                cwd: path.dirname(file),
                detached: true,
                stdio: 'ignore',
                shell: false,
                windowsHide: true
            })
            child.once('error', () => resolve(false))
            child.once('spawn', () => {
                child.unref()
                resolve(true)
            })
        } catch {
            resolve(false)
        }
    })
}

module.exports = { isExecutablePath, resolveExecutable, spawnExecutable }

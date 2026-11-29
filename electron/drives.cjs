const fs = require('fs')
const { execFile } = require('child_process')

function getDrives() {
    const drives = []
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

    for (const letter of letters) {
        const drive = letter + ':\\'

        if (fs.existsSync(drive)) {
            drives.push(drive)
        }
    }

    return drives
}

function parseLocalDriveOutput(output) {
    return output
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(drive => /^[A-Z]:$/i.test(drive))
        .map(drive => `${drive}\\`)
}

function queryLocalDrives() {
    const command = [
        'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=2 OR DriveType=3"',
        '| ForEach-Object { $_.DeviceID }'
    ].join(' ')

    return new Promise((resolve, reject) => {
        execFile(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', command],
            {
                encoding: 'utf8',
                windowsHide: true,
                timeout: 5000,
                maxBuffer: 128 * 1024
            },
            (error, stdout) => {
                if (error) {
                    reject(error)
                    return
                }

                resolve(parseLocalDriveOutput(stdout))
            }
        )
    })
}

async function getLocalDrives() {
    if (process.platform !== 'win32') {
        return getDrives()
    }

    try {
        return await queryLocalDrives()
    } catch (error) {
        console.warn('Could not determine local drive types; using accessible drives:', error)
        return getDrives()
    }
}

module.exports = {
    getDrives,
    getLocalDrives,
    parseLocalDriveOutput
}

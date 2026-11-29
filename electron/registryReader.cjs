const { execFile } = require('child_process')

function parseRegistryOutput(output) {
    const entries = []
    let currentEntry = null

    for (const line of output.split(/\r?\n/)) {
        const key = line.trim()

        if (/^HKEY_/i.test(key)) {
            if (currentEntry) {
                entries.push(currentEntry)
            }

            currentEntry = { key, values: {} }
            continue
        }

        if (!currentEntry) {
            continue
        }

        const value = line.match(/^\s*(.*?)\s+(REG_[A-Z0-9_]+)\s+(.*)$/i)

        if (value) {
            currentEntry.values[value[1].trim()] = value[3].trim()
        }
    }

    if (currentEntry) {
        entries.push(currentEntry)
    }

    return entries
}

function queryRegistryKey(key) {
    return new Promise((resolve, reject) => {
        execFile(
            'reg.exe',
            ['query', key, '/s'],
            {
                encoding: 'utf8',
                windowsHide: true,
                maxBuffer: 10 * 1024 * 1024
            },
            (error, stdout) => {
                if (!error) {
                    resolve(stdout)
                } else if (error.code === 1) {
                    resolve('')
                } else {
                    reject(error)
                }
            }
        )
    })
}

async function readRegistryEntries(keys) {
    if (process.platform !== 'win32') {
        return []
    }

    const results = await Promise.all(keys.map(async key => {
        try {
            return parseRegistryOutput(await queryRegistryKey(key))
        } catch (error) {
            console.warn(`Could not read registry key "${key}":`, error)
            return []
        }
    }))
    const entriesByKey = new Map()

    for (const entry of results.flat()) {
        entriesByKey.set(entry.key.toLowerCase(), entry)
    }

    return [...entriesByKey.values()]
}

module.exports = {
    parseRegistryOutput,
    queryRegistryKey,
    readRegistryEntries
}

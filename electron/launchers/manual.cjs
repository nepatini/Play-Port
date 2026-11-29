const fs = require('node:fs')
const path = require('node:path')
const { normalizeGamePath } = require('../gameUtils.cjs')
const { isGameExecutable } = require('../scanners/utils.cjs')
const { resolveExecutable } = require('./executable.cjs')

function createManualApprovals(directory) {
    const file = path.join(directory, 'approved-executables.json')
    let approved = []

    try {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (Array.isArray(saved)) {
            approved = saved.filter(value => typeof value === 'string')
        }
    } catch {
        // A missing or unreadable approval file grants no launch permissions.
    }

    function isApproved(executable) {
        return approved.includes(normalizeGamePath(executable))
    }

    function approve(selectedPath, expectedPath) {
        const executable = resolveExecutable(selectedPath)
        if (!executable || !isGameExecutable(executable) ||
            (expectedPath && normalizeGamePath(executable) !== normalizeGamePath(expectedPath))) {
            return null
        }

        if (!isApproved(executable)) {
            const next = [...approved, normalizeGamePath(executable)]
            fs.mkdirSync(directory, { recursive: true })
            const temporary = file + '.tmp'
            fs.writeFileSync(temporary, JSON.stringify(next))
            fs.renameSync(temporary, file)
            approved = next
        }
        return executable
    }

    return { approve, isApproved }
}

module.exports = { createManualApprovals }

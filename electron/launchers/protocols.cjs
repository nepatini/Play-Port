const allowedProtocols = new Set([
    'steam:',
    'com.epicgames.launcher:'
])

function isValidEpicLaunchTarget(target) {
    try {
        const url = new URL(target)
        const identifiers = decodeURIComponent(url.pathname.slice(1)).split(':')
        const parameters = [...url.searchParams.entries()]

        return url.protocol === 'com.epicgames.launcher:' &&
            url.hostname === 'apps' &&
            !url.username &&
            !url.password &&
            !url.port &&
            !url.hash &&
            identifiers.length === 3 &&
            identifiers.every(identifier =>
                /^[A-Za-z0-9._-]+$/.test(identifier)
            ) &&
            url.searchParams.get('action') === 'launch' &&
            (url.searchParams.get('silent') === null ||
                url.searchParams.get('silent') === 'true') &&
            parameters.every(([key]) =>
                key === 'action' || key === 'silent'
            )
    } catch {
        return false
    }
}

function isAllowedProtocol(target) {
    try {
        return allowedProtocols.has(new URL(target).protocol)
    } catch {
        return false
    }
}

module.exports = {
    isAllowedProtocol,
    isValidEpicLaunchTarget
}

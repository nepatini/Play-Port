function isValidEpicLaunchTarget(target) {
    if (typeof target !== 'string' || /[\s\\]/.test(target)) {
        return false
    }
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
            new Set(parameters.map(([key]) => key)).size === parameters.length &&
            parameters.every(([key]) =>
                key === 'action' || key === 'silent'
            )
    } catch {
        return false
    }
}

function isAllowedProtocol(target) {
    return typeof target === 'string' && (
        /^steam:\/\/rungameid\/[1-9]\d{0,9}$/.test(target) ||
        /^uplay:\/\/launch\/[1-9]\d*\/0$/i.test(target) ||
        /^origin2:\/\/game\/launch\/\?offerIds=[a-z\d_:-]+$/i.test(target) ||
        isValidEpicLaunchTarget(target)
    )
}

module.exports = {
    isAllowedProtocol,
    isValidEpicLaunchTarget
}

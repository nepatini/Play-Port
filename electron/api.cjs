const routes = Object.freeze({
    login: ['POST', '/api/login'],
    getGames: ['GET', '/api/games'],
    getGame: ['GET', '/api/games'],
    addGame: ['POST', '/api/games'],
    deleteGame: ['DELETE', '/api/games'],
    getSettings: ['GET', '/api/settings'],
    updateSettings: ['PUT', '/api/settings'],
    getAdminClients: ['GET', '/api/admin/clients'],
    updateClientSettings: ['PUT', '/api/admin/clients']
})

async function requestApi(operation, { token, body, gameId, clientId } = {}) {
    if (!Object.hasOwn(routes, operation)) {
        return { status: 400, data: { message: 'Unknown API operation' } }
    }

    const [method, route] = routes[operation]
    let pathname = route
    if (operation === 'deleteGame' || operation === 'getGame') {
        if (!Number.isSafeInteger(gameId) || gameId <= 0) {
            return { status: 400, data: { message: 'Invalid game ID' } }
        }
        pathname += '/' + gameId
    }
    if (operation === 'updateClientSettings') {
        if (!Number.isSafeInteger(clientId) || clientId <= 0) {
            return { status: 400, data: { message: 'Invalid client ID' } }
        }
        pathname += '/' + clientId + '/settings'
    }
    if (operation !== 'login' && (typeof token !== 'string' || !token)) {
        return { status: 401, data: { message: 'Sign in to continue' } }
    }

    const base = process.env.PLAYPORT_API_URL || 'http://localhost:3000'
    let url
    try {
        url = new URL(base)
        const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
            url.username || url.password || url.search || url.hash) {
            throw new Error('Invalid API URL')
        }
        url.pathname = url.pathname.replace(/\/$/, '') + pathname
    } catch {
        return { status: 0, data: { message: 'Invalid PLAYPORT_API_URL. Use HTTPS or a local HTTP URL.' } }
    }

    const headers = { Accept: 'application/json' }
    if (operation !== 'login') {
        headers.Authorization = 'Bearer ' + token
    }
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json'
    }

    try {
        const response = await fetch(url, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            redirect: 'error',
            signal: AbortSignal.timeout(10000)
        })
        const data = await response.json().catch(() => null)
        return { status: response.status, data }
    } catch {
        return { status: 0, data: { message: 'Could not reach the PlayPort server. Try again.' } }
    }
}

module.exports = { requestApi }

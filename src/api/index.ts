import type { Game, GameMetadata } from '../types/game'

export type ApiOperation =
    | 'login' | 'getGames' | 'addGame' | 'deleteGame'
    | 'getSettings' | 'updateSettings' | 'getAdminClients'
    | 'updateClientSettings'

export interface ApiOptions {
    token?: string
    gameId?: number
    clientId?: number
    body?: object
}

export interface ApiResponse {
    status: number
    data: unknown
}

export interface Session {
    token: string
    username: string
    role: 'admin' | 'member'
    clientId: number
}

interface Auth {
    token: string
    onUnauthorized: () => void
}

export interface ClientSettings {
    username: string
    clientId: number
    clientName: string
    currentGames: number
    maxGames: number
}

export interface AdminClient {
    id: number
    name: string
    currentGames: number
    maxGames: number
}

interface GameLimit {
    maxGames: number
}

export type LaunchResult = 'requested' | 'process-started' | 'launcher-opened' |
    'approval-required' | 'not-installed' | 'files-missing' | 'invalid' | 'launcher-not-found' | 'error'

export class ApiError extends Error {
    readonly status: number
    readonly code?: string

    constructor(status: number, message: string, code?: string) {
        super(message)
        this.status = status
        this.code = code
    }
}

function unwrap<T>({ status, data }: ApiResponse, auth?: Auth): T {
    if (status === 401 && auth) {
        auth.onUnauthorized()
    }

    if (status >= 200 && status < 300 && data !== null) {
        return data as T
    }

    const details = data as { message?: string; code?: string } | null
    const errors: Record<number, string> = {
        0: 'Could not reach the PlayPort server.',
        401: 'Invalid username or password.',
        403: 'Access denied.',
        404: 'Requested resource was not found.',
        409: 'The request conflicts with the current library.'
    }
    const detail = status >= 500
        ? 'The PlayPort server encountered an error.'
        : details?.message || errors[status] || 'Unexpected API response.'
    throw new ApiError(status, status > 0 && (status < 200 || status >= 300)
        ? `${status} · ${detail}`
        : detail, details?.code)
}

async function request<T>(operation: ApiOperation, options?: ApiOptions, auth?: Auth) {
    return unwrap<T>(await window.electronAPI.requestApi(operation, {
        ...options,
        token: auth?.token
    }), auth)
}

export async function login(username: string, password: string) {
    const session = await request<Session>('login', { body: { username, password } })
    if (typeof session.token !== 'string' || !session.token || typeof session.username !== 'string' ||
        !Number.isSafeInteger(session.clientId) || !['admin', 'member'].includes(session.role)) {
        throw new Error('Unexpected login response.')
    }
    return session
}

export async function getGames(auth: Auth) {
    const games = await request<Game[]>('getGames', undefined, auth)
    if (!Array.isArray(games)) {
        throw new Error('Unexpected game library response.')
    }
    return games
}

export function addGame(auth: Auth, game: Pick<Game, 'name' | 'gamePath'> & GameMetadata, refreshPlatform = false) {
    return request('addGame', { body: { ...game, refreshPlatform } }, auth)
}

export function deleteGame(auth: Auth, gameId: number) {
    return request('deleteGame', { gameId }, auth)
}

export function getSettings(auth: Auth) {
    return request<ClientSettings>('getSettings', undefined, auth)
}

export function updateSettings(auth: Auth, settings: GameLimit) {
    return request<GameLimit>('updateSettings', { body: settings }, auth)
}

export function getAdminClients(auth: Auth) {
    return request<AdminClient[]>('getAdminClients', undefined, auth)
}

export function updateClientSettings(auth: Auth, clientId: number, settings: GameLimit) {
    return request<AdminClient>('updateClientSettings', { clientId, body: settings }, auth)
}

export async function playGame(auth: Auth, gameId: number) {
    return unwrap<LaunchResult>(await window.electronAPI.playGame(gameId, auth.token), auth)
}

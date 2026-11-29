import type { Game, GameMetadata, ScanMode, ScannedGame } from './types/game'

declare global {
    interface Window {
        electronAPI: {
            getGames: (clientId: number) => Promise<Game[]>

            addGame: (
                name: string,
                gamePath: string,
                clientId: number,
                metadata?: GameMetadata
            ) => Promise<'success' | 'duplicate' | 'invalid' | 'limit'>

            deleteGame: (
                gameId: number,
                clientId: number
            ) => Promise<boolean>

            scanGames: (
                mode?: ScanMode,
                scanId?: string
            ) => Promise<ScannedGame[]>

            cancelScanGames: (scanId: string) => Promise<boolean>

            playGame: (
                gameId: number,
                clientId: number
            ) => Promise<
                'success' |
                'invalid' |
                'notfound' |
                'launcher-not-found' |
                'error'
            >
        }
    }
}

export {}
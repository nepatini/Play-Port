import type { ApiOperation, ApiOptions, ApiResponse } from './api'
import type { ScanMode, ScannedGame } from './types/game'

declare global {
    interface Window {
        electronAPI: {
            requestApi: (operation: ApiOperation, options: ApiOptions) => Promise<ApiResponse>

            chooseExecutable: () => Promise<string | null>

            scanGames: (
                mode?: ScanMode,
                scanId?: string
            ) => Promise<ScannedGame[]>

            cancelScanGames: (scanId: string) => Promise<boolean>

            playGame: (gameId: number, token: string) => Promise<ApiResponse>
        }
    }
}

export {}

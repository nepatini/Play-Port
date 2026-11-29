export type LaunchType =
    | 'steam'
    | 'epic'
    | 'platform'
    | 'minecraft-launcher'
    | 'executable'

export type ScanMode = 'quick' | 'full'

export interface Game {
    id: number
    name: string
    gamePath: string
    clientId: number
    platform: string | null
    appId: string | null
    launchTarget: string | null
    launchType: LaunchType | null
}

export interface GameMetadata {
    platform?: string | null
    appId?: string | null
    launchTarget?: string | null
    launchType?: LaunchType | null
}

export interface ScannedGame {
    name: string
    gamePath: string
    platform: string
    appId: string | null
    launchTarget: string
    launchType: LaunchType
}

import type { ScanMode } from '../types/game'

interface GameFormProps {
    name: string
    gamePath: string
    busy: boolean
    onNameChange: (name: string) => void
    onGamePathChange: (gamePath: string) => void
    onAddGame: () => void
    onScan: (mode: ScanMode) => void
}

function GameForm({
    name,
    gamePath,
    busy,
    onNameChange,
    onGamePathChange,
    onAddGame,
    onScan
}: GameFormProps) {
    return (
        <>
            <h2>Game Library</h2>

            <input
                placeholder="Game name"
                value={name}
                onChange={event => onNameChange(event.target.value)}
            />

            <input
                placeholder="Game .exe path"
                value={gamePath}
                onChange={event => onGamePathChange(event.target.value)}
            />

            <button onClick={onAddGame} disabled={busy}>
                Add Game
            </button>

            <button onClick={() => onScan('quick')} disabled={busy}>
                Quick Scan
            </button>

            <button onClick={() => onScan('full')} disabled={busy}>
                Full Scan
            </button>
        </>
    )
}

export default GameForm

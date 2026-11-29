import type { ScannedGame } from '../types/game'

interface ScanResultsProps {
    clientId: number
    games: ScannedGame[]
    selectedGameKeys: string[]
    busy: boolean
    getGameKey: (game: ScannedGame) => string
    getStatus: (game: ScannedGame) => 'new' | 'refresh'
    onToggle: (game: ScannedGame) => void
    onAddSelected: () => void
    onClose: () => void
}

function ScanResults({
    clientId,
    games,
    selectedGameKeys,
    busy,
    getGameKey,
    getStatus,
    onToggle,
    onAddSelected,
    onClose
}: ScanResultsProps) {
    return (
        <div>
            <hr />
            <h3>Scanned Games</h3>

            <p>Select games to add to Client {clientId}:</p>

            {games.length === 0 && <p>No new games found.</p>}

            {games.map(game => {
                const gameKey = getGameKey(game)
                const refreshesMetadata = getStatus(game) === 'refresh'

                return (
                    <label className="scan-game" key={gameKey}>
                        <input
                            type="checkbox"
                            checked={selectedGameKeys.includes(gameKey)}
                            onChange={() => onToggle(game)}
                            disabled={busy}
                        />

                        <span>
                            {game.name} ({game.platform})
                            {refreshesMetadata
                                ? ' - update platform info'
                                : ''}
                        </span>
                    </label>
                )
            })}

            <br />

            <button
                onClick={onAddSelected}
                disabled={busy || selectedGameKeys.length === 0}
            >
                Add Selected Games ({selectedGameKeys.length})
            </button>

            <button disabled={busy} onClick={onClose}>
                Cancel
            </button>
        </div>
    )
}

export default ScanResults

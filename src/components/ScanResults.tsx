import type { ScannedGame } from '../types/game'

interface ScanResultsProps {
    games: ScannedGame[]
    selectedGameKeys: string[]
    busy: boolean
    getGameKey: (game: ScannedGame) => string
    getStatus: (game: ScannedGame) => 'new' | 'refresh'
    onToggle: (game: ScannedGame) => void
    onSelectAll: () => void
    onDeselectAll: () => void
    onAddSelected: () => void
    onClose: () => void
}

function ScanResults({
    games,
    selectedGameKeys,
    busy,
    getGameKey,
    getStatus,
    onToggle,
    onSelectAll,
    onDeselectAll,
    onAddSelected,
    onClose
}: ScanResultsProps) {
    return (
        <div className="modal-backdrop">
            <section className="scan-dialog" role="dialog" aria-modal="true" aria-labelledby="scan-title">
                <h2 id="scan-title">Scan results</h2>
                <div className="scan-list">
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
                                    {game.name} <span className="muted">({game.platform})</span>
                                    {refreshesMetadata ? ' — update platform info' : ''}
                                </span>
                            </label>
                        )
                    })}
                </div>
                <div className="button-row scan-actions">
                    <button onClick={onSelectAll} disabled={busy || games.length === 0}>
                        Select All
                    </button>
                    <button onClick={onDeselectAll} disabled={busy || selectedGameKeys.length === 0}>
                        Deselect All
                    </button>
                    <span className="scan-selection-count">
                        Selected: {selectedGameKeys.length}
                    </span>
                    <button
                        className="button-primary"
                        onClick={onAddSelected}
                        disabled={busy || selectedGameKeys.length === 0}
                    >
                        Import
                    </button>
                    <button disabled={busy} onClick={onClose}>
                        Cancel
                    </button>
                </div>
            </section>
        </div>
    )
}

export default ScanResults

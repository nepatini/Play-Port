interface GameFormProps {
    name: string
    gamePath: string
    busy: boolean
    onNameChange: (name: string) => void
    onGamePathChange: (gamePath: string) => void
    onAddGame: () => void
    onCancel: () => void
}

function GameForm({
    name,
    gamePath,
    busy,
    onNameChange,
    onGamePathChange,
    onAddGame,
    onCancel
}: GameFormProps) {
    return (
        <section className="panel add-game-form">
            <h2>Add a game</h2>
            <div className="form-field">
                <label htmlFor="game-name">Game name</label>
                <input
                    id="game-name"
                    value={name}
                    onChange={event => onNameChange(event.target.value)}
                />
            </div>
            <div className="form-field">
                <label htmlFor="game-path">Executable path</label>
                <input
                    id="game-path"
                    value={gamePath}
                    onChange={event => onGamePathChange(event.target.value)}
                />
            </div>
            <div className="button-row">
                <button className="button-primary" onClick={onAddGame} disabled={busy}>
                    Add Game
                </button>
                <button onClick={onCancel} disabled={busy}>
                    Cancel
                </button>
            </div>
        </section>
    )
}

export default GameForm

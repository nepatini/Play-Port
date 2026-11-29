import type { Game } from '../types/game'

interface GameListProps {
    games: Game[]
    search: string
    onSearchChange: (search: string) => void
    onPlay: (gameId: number) => void
    onDelete: (gameId: number) => void
}

function GameList({
    games,
    search,
    onSearchChange,
    onPlay,
    onDelete
}: GameListProps) {
    const filteredGames = games.filter(game =>
        game.name.toLowerCase().includes(search.toLowerCase())
    )

    return (
        <>
            <hr />

            <input
                placeholder="Search games..."
                value={search}
                onChange={event => onSearchChange(event.target.value)}
            />

            <h3>Games ({filteredGames.length})</h3>

            <ul>
                {filteredGames.map(game => (
                    <li key={game.id}>
                        {game.name} ({game.platform || 'Manual'})
                        {' '}
                        <button onClick={() => onPlay(game.id)}>
                            Play
                        </button>
                        {' '}
                        <button onClick={() => onDelete(game.id)}>
                            Delete
                        </button>
                    </li>
                ))}
            </ul>
        </>
    )
}

export default GameList

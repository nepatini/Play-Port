import type { Game } from '../types/game'

interface GameListProps {
    games: Game[]
    search: string
    platformFilter: string
    onPlay: (gameId: number) => void
    onDelete?: (gameId: number) => void
    busy: boolean
}

function GameList({
    games,
    search,
    platformFilter,
    onPlay,
    onDelete,
    busy
}: GameListProps) {
    const filteredGames = games.filter(game =>
        game.name.toLowerCase().includes(search.toLowerCase()) &&
        matchesPlatform(game.platform, platformFilter)
    )

    return (
        <section className="game-list">
            <div className="table-heading">
                <h2>Games</h2>
                <span>{filteredGames.length} shown</span>
            </div>
            <div className="table-scroll">
                <table>
                    <thead>
                        <tr>
                            <th scope="col">Game name</th>
                            <th scope="col">Platform</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredGames.map(game => (
                            <tr key={game.id} data-game-id={game.id}>
                                <td>{game.name}</td>
                                <td>{game.platform || 'Other'}</td>
                                <td className="table-actions">
                                    <button
                                        className="button-primary"
                                        disabled={busy}
                                        onClick={() => onPlay(game.id)}
                                    >
                                        Play
                                    </button>
                                    {onDelete && (
                                        <button
                                            disabled={busy}
                                            onClick={() => onDelete(game.id)}
                                        >
                                            Delete
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {filteredGames.length === 0 && (
                            <tr>
                                <td className="empty-table" colSpan={3}>
                                    No games match this filter.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </section>
    )
}

function matchesPlatform(platform: string | null, filter: string) {
    if (filter === 'All Games') {
        return true
    }

    const normalizedPlatform = platform?.trim().toLowerCase() || ''
    const knownPlatforms = [
        'steam',
        'epic games',
        'riot games',
        'ubisoft connect',
        'rockstar games',
        'ea app',
        'battle.net',
        'gog',
        'minecraft',
        'minecraft launcher'
    ]

    if (filter === 'Other') {
        return !knownPlatforms.includes(normalizedPlatform)
    }

    if (filter === 'Minecraft') {
        return ['minecraft', 'minecraft launcher'].includes(normalizedPlatform)
    }

    return normalizedPlatform === filter.toLowerCase()
}

export default GameList

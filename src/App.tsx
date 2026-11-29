import { useCallback, useEffect, useRef, useState } from 'react'
import type { Game, ScanMode, ScannedGame } from './types/game'
import {
    getExistingGame,
    getScannedGameKey,
    needsMetadataRefresh
} from './gameUtils'
import GameForm from './components/GameForm'
import ScanControls from './components/ScanControls'
import ScanResults from './components/ScanResults'
import GameList from './components/GameList'
import './App.css'

function App() {
    const [games, setGames] = useState<Game[]>([])
    const [clientId, setClientId] = useState(1)
    const [name, setName] = useState('')
    const [gamePath, setGamePath] = useState('')
    const [search, setSearch] = useState('')
    const [scannedGames, setScannedGames] = useState<ScannedGame[]>([])
    const [selectedGames, setSelectedGames] = useState<string[]>([])
    const [showScan, setShowScan] = useState(false)
    const [busy, setBusy] = useState(false)
    const [cancellingScan, setCancellingScan] = useState(false)
    const [scanStatus, setScanStatus] = useState('')
    const [scanMode, setScanMode] = useState<ScanMode | null>(null)
    const activeScanId = useRef<string | null>(null)
    const scanCancelled = useRef(false)
    const scanSequence = useRef(0)

    const loadGames = useCallback(() => {
        return window.electronAPI.getGames(clientId)
    }, [clientId])

    const refreshGames = useCallback(async () => {
        try {
            setGames(await loadGames())
        } catch (error) {
            console.error('Could not load games:', error)
        }
    }, [loadGames])

    useEffect(() => {
        let isCurrent = true

        void loadGames()
            .then(data => {
                if (isCurrent) {
                    setGames(data)
                }
            })
            .catch(error => {
                console.error('Could not load games:', error)
            })

        return () => {
            isCurrent = false
        }
    }, [loadGames])

    function changeClient(nextClientId: number) {
        setClientId(nextClientId)
        setScannedGames([])
        setSelectedGames([])
        setShowScan(false)
    }

    async function addGame() {
        if (name === '' || gamePath === '') {
            alert('Fill all fields')
            return
        }

        try {
            const result = await window.electronAPI.addGame(
                name,
                gamePath,
                clientId,
                {
                    platform: 'Manual',
                    appId: null,
                    launchTarget: gamePath,
                    launchType: 'executable'
                }
            )

            if (result === 'success') {
                setName('')
                setGamePath('')
                await refreshGames()
            } else if (result === 'duplicate') {
                alert('Game already exists')
            } else if (result === 'limit') {
                alert('Game limit reached')
            } else {
                alert('Invalid .exe file')
            }
        } catch (error) {
            console.error('Could not add game:', error)
            alert('Could not add game')
        }
    }

    async function scanGames(mode: ScanMode) {
        if (busy || activeScanId.current) {
            return
        }

        const scanId = `renderer-${++scanSequence.current}`
        activeScanId.current = scanId
        scanCancelled.current = false
        setCancellingScan(false)
        setBusy(true)
        setScanMode(mode)
        setScanStatus(
            mode === 'full'
                ? 'Full Scan is searching available drives...'
                : 'Quick Scan is checking installed platforms...'
        )

        try {
            const found = await window.electronAPI.scanGames(mode, scanId)
            const available = found.filter(game => {
                const existing = getExistingGame(games, game)
                return !existing || needsMetadataRefresh(existing, game)
            })

            setScannedGames(available)
            setSelectedGames([])
            setShowScan(true)
            setScanStatus(
                `${mode === 'full' ? 'Full' : 'Quick'} Scan complete. ` +
                `Found ${available.length} new candidates.`
            )
        } catch (error) {
            if (scanCancelled.current) {
                setScanStatus('Full Scan cancelled.')
            } else {
                console.error('Game scan failed:', error)
                setScanStatus(
                    'Could not scan games. Check the scan logs and try again.'
                )
            }
        } finally {
            activeScanId.current = null
            setBusy(false)
            setScanMode(null)
            setCancellingScan(false)
        }
    }

    async function cancelFullScan() {
        const scanId = activeScanId.current

        if (!scanId || scanMode !== 'full') {
            return
        }

        scanCancelled.current = true
        setCancellingScan(true)
        setScanStatus('Cancelling Full Scan...')

        try {
            await window.electronAPI.cancelScanGames(scanId)
        } catch (error) {
            console.error('Could not cancel game scan:', error)
            setScanStatus('Could not cancel Full Scan.')
        }
    }

    function toggleGame(game: ScannedGame) {
        const gameKey = getScannedGameKey(game)

        setSelectedGames(current =>
            current.includes(gameKey)
                ? current.filter(key => key !== gameKey)
                : [...current, gameKey]
        )
    }

    async function addSelectedGames() {
        setBusy(true)
        let processed = 0

        try {
            for (const game of scannedGames) {
                if (!selectedGames.includes(getScannedGameKey(game))) {
                    continue
                }

                const result = await window.electronAPI.addGame(
                    game.name,
                    game.gamePath,
                    clientId,
                    {
                        platform: game.platform,
                        appId: game.appId,
                        launchTarget: game.launchTarget,
                        launchType: game.launchType
                    }
                )

                if (result === 'success' || result === 'duplicate') {
                    processed++
                } else if (result === 'limit') {
                    alert('Game limit reached')
                    break
                }
            }

            alert('Added or refreshed games: ' + processed)
            setShowScan(false)
            setScannedGames([])
            setSelectedGames([])
            await refreshGames()
        } catch (error) {
            console.error('Could not import scanned games:', error)
            alert('Could not add some games')
            await refreshGames()
        } finally {
            setBusy(false)
        }
    }

    async function playGame(gameId: number) {
        try {
            const result = await window.electronAPI.playGame(gameId, clientId)

            if (result === 'invalid') {
                alert('Game file not found')
            } else if (result === 'notfound') {
                alert('Game not found')
            } else if (result === 'launcher-not-found') {
                alert(
                    'The original game launcher shortcut was not found. ' +
                    'Open the platform launcher once and try again.'
                )
            } else if (result === 'error') {
                alert('Could not launch game')
            }
        } catch (error) {
            console.error('Could not launch game:', error)
            alert('Could not launch game')
        }
    }

    async function deleteGame(gameId: number) {
        const confirmed = confirm('Delete this game?')

        if (!confirmed) {
            return
        }

        try {
            const deleted = await window.electronAPI.deleteGame(
                gameId,
                clientId
            )

            if (deleted) {
                await refreshGames()
            } else {
                alert('Game not found')
            }
        } catch (error) {
            console.error('Could not delete game:', error)
            alert('Could not delete game')
        }
    }

    function getScannedGameStatus(
        game: ScannedGame
    ): 'new' | 'refresh' {
        const existing = getExistingGame(games, game)
        return existing && needsMetadataRefresh(existing, game)
            ? 'refresh'
            : 'new'
    }

    return (
        <div>
            <h1>PlayPort</h1>

            <label>Client: </label>
            <select
                value={clientId}
                disabled={busy}
                onChange={event => changeClient(Number(event.target.value))}
            >
                <option value={1}>Client 1</option>
                <option value={2}>Client 2</option>
            </select>

            <hr />

            <GameForm
                name={name}
                gamePath={gamePath}
                busy={busy}
                onNameChange={setName}
                onGamePathChange={setGamePath}
                onAddGame={addGame}
                onScan={scanGames}
            />

            <ScanControls
                status={scanStatus}
                mode={scanMode}
                busy={busy}
                cancelling={cancellingScan}
                onCancel={cancelFullScan}
            />

            {showScan && (
                <ScanResults
                    clientId={clientId}
                    games={scannedGames}
                    selectedGameKeys={selectedGames}
                    busy={busy}
                    getGameKey={getScannedGameKey}
                    getStatus={getScannedGameStatus}
                    onToggle={toggleGame}
                    onAddSelected={addSelectedGames}
                    onClose={() => setShowScan(false)}
                />
            )}

            <GameList
                games={games}
                search={search}
                onSearchChange={setSearch}
                onPlay={playGame}
                onDelete={deleteGame}
            />
        </div>
    )
}

export default App

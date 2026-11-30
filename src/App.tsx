import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Game, ScanMode, ScannedGame } from './types/game'
import {
    getExistingGame,
    getScannedGameKey,
    needsMetadataRefresh
} from './gameUtils'
import {
    addGame,
    ApiError,
    deleteGame,
    getGames,
    getAdminClients,
    getSettings,
    playGame,
    updateClientSettings
} from './api'
import type { AdminClient, ClientSettings, Session } from './api'
import GameForm from './components/GameForm'
import GameList from './components/GameList'
import LoginForm from './components/LoginForm'
import ScanControls from './components/ScanControls'
import ScanResults from './components/ScanResults'
import SettingsPanel from './components/SettingsPanel'
import './App.css'

const navigationItems = [
    'All Games',
    'Steam',
    'Epic Games',
    'Riot Games',
    'Ubisoft Connect',
    'Rockstar Games',
    'EA App',
    'Battle.net',
    'GOG',
    'Minecraft',
    'Other',
    'Settings'
] as const

type NavigationItem = typeof navigationItems[number]

interface AuthState {
    session: Session | null
    notice: string
}

function App() {
    const [authState, setAuthState] = useState<AuthState>({
        session: null,
        notice: ''
    })
    const { session, notice } = authState

    if (!session) {
        return (
            <LoginForm
                notice={notice}
                onLogin={newSession => setAuthState({
                    session: newSession,
                    notice: ''
                })}
            />
        )
    }

    function endSession(message: string) {
        setAuthState(current =>
            current === authState
                ? { session: null, notice: message }
                : current
        )
    }

    return (
        <Library
            session={session}
            onUnauthorized={() =>
                endSession('Your session has expired. Please sign in again.')
            }
            onLogout={() => endSession('')}
        />
    )
}

interface LibraryProps {
    session: Session
    onUnauthorized: () => void
    onLogout: () => void
}

function Library({ session, onUnauthorized, onLogout }: LibraryProps) {
    const benchmarkMode =
        new URLSearchParams(window.location.search).get('benchmark') === '1'
    const [games, setGames] = useState<Game[]>([])
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const [name, setName] = useState('')
    const [gamePath, setGamePath] = useState('')
    const [search, setSearch] = useState('')
    const [activeSection, setActiveSection] =
        useState<NavigationItem>('All Games')
    const [showAddGame, setShowAddGame] = useState(false)
    const [scannedGames, setScannedGames] = useState<ScannedGame[]>([])
    const [selectedGames, setSelectedGames] = useState<string[]>([])
    const [showScan, setShowScan] = useState(false)
    const [busy, setBusy] = useState(false)
    const [cancellingScan, setCancellingScan] = useState(false)
    const [scanStatus, setScanStatus] = useState('')
    const [scanMode, setScanMode] = useState<ScanMode | null>(null)
    const [settings, setSettings] = useState<ClientSettings | null>(null)
    const [adminClients, setAdminClients] = useState<AdminClient[]>([])
    const [settingsLoading, setSettingsLoading] = useState(false)
    const activeScanId = useRef<string | null>(null)
    const scanCancelled = useRef(false)
    const activeSession = useRef(false)
    const benchmarkLoadStartedAt = useRef<number | null>(null)
    const benchmarkLoadedCount = useRef<number | null>(null)
    const auth = { token: session.token, onUnauthorized }

    const reportError = useCallback((requestError: unknown) => {
        if (!(requestError instanceof ApiError && requestError.status === 401)) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : 'Unexpected error.'
            )
        }
    }, [])

    const loadGames = useCallback(() => {
        return getGames({ token: session.token, onUnauthorized })
    }, [session.token, onUnauthorized])

    const loadSettings = useCallback(() => {
        return getSettings({ token: session.token, onUnauthorized })
    }, [session.token, onUnauthorized])

    const loadAdminClients = useCallback(() => {
        return getAdminClients({ token: session.token, onUnauthorized })
    }, [session.token, onUnauthorized])

    const refreshGames = useCallback(async () => {
        try {
            setGames(await loadGames())
        } catch (requestError) {
            reportError(requestError)
        }
    }, [loadGames, reportError])

    useEffect(() => {
        let current = true

        if (benchmarkMode) {
            benchmarkLoadStartedAt.current = performance.now()
            benchmarkLoadedCount.current = null
        }

        void loadGames()
            .then(result => {
                if (current) {
                    if (benchmarkMode) {
                        benchmarkLoadedCount.current = result.length
                    }
                    setGames(result)
                }
            })
            .catch(requestError => {
                if (current) {
                    reportError(requestError)
                }
            })

        return () => {
            current = false
        }
    }, [benchmarkMode, loadGames, reportError])

    useLayoutEffect(() => {
        const startedAt = benchmarkLoadStartedAt.current
        const expectedRows = benchmarkLoadedCount.current
        if (!benchmarkMode || startedAt === null || expectedRows === null) {
            return
        }

        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
                const renderedRows = document.querySelectorAll(
                    '.game-list tbody tr[data-game-id]'
                ).length
                window.dispatchEvent(new CustomEvent(
                    'playport:library-load-complete',
                    {
                        detail: {
                            startedAt,
                            finishedAt: performance.now(),
                            receivedCount: expectedRows,
                            renderedRows,
                            filter: activeSection,
                            search
                        }
                    }
                ))
                benchmarkLoadStartedAt.current = null
                benchmarkLoadedCount.current = null
            })
        })

        return () => cancelAnimationFrame(frame)
    }, [activeSection, benchmarkMode, games, search])

    useEffect(() => {
        activeSession.current = true

        return () => {
            activeSession.current = false
            if (activeScanId.current) {
                void window.electronAPI.cancelScanGames(
                    activeScanId.current
                ).catch(() => {})
            }
        }
    }, [])

    useEffect(() => {
        if (activeSection !== 'Settings') {
            return
        }

        let current = true

        const request = session.role === 'admin'
            ? loadAdminClients().then(clients => {
                if (current) {
                    setAdminClients(clients)
                }
            })
            : loadSettings().then(clientSettings => {
                if (current) {
                    setSettings(clientSettings)
                }
            })

        void request
            .catch(reportError)
            .finally(() => {
                if (current) {
                    setSettingsLoading(false)
                }
            })

        return () => {
            current = false
        }
    }, [activeSection, loadAdminClients, loadSettings, reportError, session.role])

    async function chooseExecutable() {
        setError('')
        setBusy(true)
        try {
            const executable = await window.electronAPI.chooseExecutable()
            if (executable) {
                setGamePath(executable)
            }
        } catch (error) {
            reportError(error)
        } finally {
            setBusy(false)
        }
    }

    async function addManualGame() {
        setError('')
        setNotice('')
        if (!name.trim() || !gamePath.trim()) {
            setError('Enter a game name and choose a local executable.')
            return
        }

        setBusy(true)
        try {
            await addGame(auth, {
                name: name.trim(),
                gamePath: gamePath.trim(),
                platform: 'Manual',
                launchType: 'executable'
            })
            setName('')
            setGamePath('')
            setShowAddGame(false)
            await refreshGames()
        } catch (requestError) {
            if (requestError instanceof ApiError && requestError.status === 409) {
                await refreshGames()
            }
            reportError(requestError)
        } finally {
            setBusy(false)
        }
    }

    async function scanGames(mode: ScanMode) {
        if (busy || activeScanId.current) {
            return
        }

        const scanId = crypto.randomUUID()
        activeScanId.current = scanId
        scanCancelled.current = false
        setShowAddGame(false)
        setError('')
        setNotice('')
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
        } catch (scanError) {
            if (scanCancelled.current) {
                setScanStatus(`${mode === 'full' ? 'Full' : 'Quick'} Scan cancelled.`)
            } else {
                console.error('Game scan failed:', scanError)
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
        } catch (cancelError) {
            console.error('Could not cancel game scan:', cancelError)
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

    function selectAllGames() {
        setSelectedGames(scannedGames.map(getScannedGameKey))
    }

    function deselectAllGames() {
        setSelectedGames([])
    }

    async function addSelectedGames() {
        setError('')
        setNotice('')
        setBusy(true)
        const completed: string[] = []

        try {
            const selected = scannedGames.filter(game =>
                selectedGames.includes(getScannedGameKey(game))
            )

            for (const game of selected) {
                if (!activeSession.current) {
                    return
                }

                await addGame(auth, game, true)

                completed.push(getScannedGameKey(game))
            }

            setShowScan(false)
        } catch (requestError) {
            reportError(requestError)
        } finally {
            if (activeSession.current) {
                setScannedGames(current =>
                    current.filter(game =>
                        !completed.includes(getScannedGameKey(game))
                    )
                )
                setSelectedGames(current =>
                    current.filter(key => !completed.includes(key))
                )
                setScanStatus(`Added or refreshed games: ${completed.length}`)
                await refreshGames()
                setBusy(false)
            }
        }
    }

    async function launchGame(gameId: number) {
        setError('')
        setNotice('Checking the local installation and preparing the launch...')
        setBusy(true)
        try {
            const result = await playGame(auth, gameId)
            const errors = {
                invalid: 'The executable path or platform launch link is invalid.',
                'launcher-not-found': 'Original launcher not found. Install or repair the platform launcher.',
                'not-installed': 'No matching local installation was found. Install the game or rescan the library.',
                'files-missing': 'Game files not found. Verify the installation and rescan.',
                'approval-required': 'Executable selection was cancelled.',
                error: 'Could not send the launch request.'
            }
            if (result === 'requested') {
                setNotice('Game launch request sent. Sign in to the original platform if prompted.')
            } else if (result === 'launcher-opened') {
                setNotice('Launcher start requested. Sign in if prompted and select Play there.')
            } else if (result === 'process-started') {
                setNotice('Game executable process started.')
            } else {
                setNotice('')
                setError(errors[result])
            }
        } catch (requestError) {
            setNotice('')
            reportError(requestError)
        } finally {
            setBusy(false)
        }
    }

    async function removeGame(gameId: number) {
        if (!confirm('Delete this game?')) {
            return
        }

        setError('')
        setBusy(true)
        try {
            await deleteGame(auth, gameId)
            await refreshGames()
        } catch (requestError) {
            reportError(requestError)
        } finally {
            setBusy(false)
        }
    }

    async function saveClientSettings(clientId: number, maxGames: number) {
        setError('')
        setNotice('')
        try {
            const updatedClient = await updateClientSettings(
                auth,
                clientId,
                { maxGames }
            )
            setAdminClients(current => current.map(client =>
                client.id === clientId ? updatedClient : client
            ))
            setNotice('Settings saved.')
        } catch (requestError) {
            reportError(requestError)
        }
    }

    function changeClientLimit(clientId: number, maxGames: number) {
        setAdminClients(current => current.map(client =>
            client.id === clientId ? { ...client, maxGames } : client
        ))
    }

    function selectSection(section: NavigationItem) {
        setActiveSection(section)
        setShowAddGame(false)
        setError('')
        setNotice('')
        if (section === 'Settings') {
            setSettingsLoading(true)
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

    const roleLabel = session.role === 'admin' ? 'Admin' : 'Member'

    return (
        <div className="app-shell">
            <header className="app-header">
                <span className="brand">PlayPort</span>
                <div className="user-actions">
                    <span>{session.username} | {roleLabel}</span>
                    <button onClick={onLogout}>Logout</button>
                </div>
            </header>

            <div className="app-body">
                <nav className="sidebar" aria-label="Main navigation">
                    {navigationItems.map(item => (
                        <button
                            key={item}
                            className={activeSection === item ? 'nav-item active' : 'nav-item'}
                            aria-current={activeSection === item ? 'page' : undefined}
                            onClick={() => selectSection(item)}
                        >
                            {item}
                        </button>
                    ))}
                </nav>

                <main className="main-content">
                    {error && <p className="message-error" role="alert">{error}</p>}
                    {notice && <p className="message-success" role="status">{notice}</p>}

                    {activeSection === 'Settings' ? (
                        <SettingsPanel
                            role={session.role}
                            settings={settings}
                            clients={adminClients}
                            loading={settingsLoading}
                            onMaxGamesChange={changeClientLimit}
                            onSaveClient={saveClientSettings}
                        />
                    ) : (
                        <>
                            <div className="page-heading">
                                <h1>{activeSection === 'All Games' ? 'Library' : activeSection}</h1>
                            </div>

                            <div className="toolbar">
                                <input
                                    className="search-input"
                                    aria-label="Search games"
                                    placeholder="Search games..."
                                    value={search}
                                    onChange={event => setSearch(event.target.value)}
                                />
                                <button
                                    className="button-primary"
                                    disabled={busy}
                                    onClick={() => scanGames('quick')}
                                >
                                    Quick Scan
                                </button>
                                <button
                                    className="button-primary"
                                    disabled={busy}
                                    onClick={() => scanGames('full')}
                                >
                                    Full Scan
                                </button>
                                <button
                                    className="button-primary"
                                    disabled={busy}
                                    onClick={() => setShowAddGame(current => !current)}
                                >
                                    Add Game
                                </button>
                            </div>

                            <ScanControls
                                status={scanStatus}
                                mode={scanMode}
                                busy={busy}
                                cancelling={cancellingScan}
                                onCancel={cancelFullScan}
                            />

                            {showAddGame && (
                                <GameForm
                                    name={name}
                                    gamePath={gamePath}
                                    busy={busy}
                                    onNameChange={setName}
                                    onChooseExecutable={chooseExecutable}
                                    onAddGame={addManualGame}
                                    onCancel={() => setShowAddGame(false)}
                                />
                            )}

                            <GameList
                                games={games}
                                search={search}
                                platformFilter={activeSection}
                                onPlay={launchGame}
                                onDelete={removeGame}
                                busy={busy}
                            />
                        </>
                    )}
                </main>
            </div>

            {showScan && (
                <ScanResults
                    games={scannedGames}
                    selectedGameKeys={selectedGames}
                    busy={busy}
                    getGameKey={getScannedGameKey}
                    getStatus={getScannedGameStatus}
                    onToggle={toggleGame}
                    onSelectAll={selectAllGames}
                    onDeselectAll={deselectAllGames}
                    onAddSelected={addSelectedGames}
                    onClose={() => setShowScan(false)}
                />
            )}
        </div>
    )
}

export default App

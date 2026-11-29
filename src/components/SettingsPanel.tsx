interface SettingsPanelProps {
    clientName: string
    username: string
    role: string
    gameCount: number
    maxGames: number | null
    loading: boolean
    saving: boolean
    onMaxGamesChange?: (maxGames: number | null) => void
    onSave?: () => void
}

function SettingsPanel({
    clientName,
    username,
    role,
    gameCount,
    maxGames,
    loading,
    saving,
    onMaxGamesChange,
    onSave
}: SettingsPanelProps) {
    return (
        <section className="settings-panel">
            <div className="page-heading">
                <h1>Settings</h1>
            </div>
            <div className="panel settings-details">
                <div className="settings-row">
                    <span>Client name</span>
                    <strong>{clientName}</strong>
                </div>
                <div className="settings-row">
                    <span>Username</span>
                    <strong>{username}</strong>
                </div>
                <div className="settings-row">
                    <span>Role</span>
                    <strong>{role}</strong>
                </div>
                <div className="settings-row">
                    <span>Library size</span>
                    <strong>{gameCount}</strong>
                </div>
                <div className="settings-row settings-limit">
                    {onMaxGamesChange
                        ? <label htmlFor="max-games">Maximum games</label>
                        : <span>Maximum games</span>}
                    {loading ? (
                        <span className="muted">Loading…</span>
                    ) : onMaxGamesChange ? (
                        <input
                            id="max-games"
                            type="number"
                            min={1}
                            step={1}
                            value={maxGames ?? ''}
                            disabled={saving}
                            onChange={event => {
                                const value = event.target.valueAsNumber
                                onMaxGamesChange(Number.isNaN(value) ? null : value)
                            }}
                        />
                    ) : <strong>{maxGames ?? '?'}</strong>}
                </div>
                {onSave && <button
                    className="button-primary"
                    disabled={loading || saving || maxGames === null || maxGames < 1}
                    onClick={onSave}
                >
                    {saving ? 'Saving…' : 'Save'}
                </button>}
            </div>
        </section>
    )
}

export default SettingsPanel

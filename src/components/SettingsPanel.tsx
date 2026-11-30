import { useState } from 'react'
import type { AdminClient, ClientSettings } from '../api'

interface SettingsPanelProps {
    role: 'admin' | 'member'
    settings: ClientSettings | null
    clients: AdminClient[]
    loading: boolean
    onMaxGamesChange: (clientId: number, maxGames: number) => void
    onSaveClient: (clientId: number, maxGames: number) => Promise<void>
}

function ClientLimitRow({
    client,
    maxGames,
    onMaxGamesChange,
    onSave
}: {
    client: AdminClient
    maxGames: number
    onMaxGamesChange: (clientId: number, maxGames: number) => void
    onSave: (clientId: number, maxGames: number) => Promise<void>
}) {
    const [saving, setSaving] = useState(false)

    async function save() {
        setSaving(true)
        try {
            await onSave(client.id, maxGames)
        } finally {
            setSaving(false)
        }
    }

    return (
        <tr>
            <td>{client.id}</td>
            <td>{client.name}</td>
            <td>{client.currentGames}</td>
            <td>
                <input
                    aria-label={`Max games for ${client.name}`}
                    type="number"
                    min={1}
                    step={1}
                    value={maxGames}
                    disabled={saving}
                    onChange={event => {
                        const value = event.target.valueAsNumber
                        onMaxGamesChange(client.id, Number.isNaN(value) ? 0 : value)
                    }}
                />
            </td>
            <td className="table-actions">
                <button
                    className="button-primary"
                    disabled={saving || !Number.isInteger(maxGames) || maxGames < 1}
                    onClick={() => void save()}
                >
                    {saving ? 'Saving…' : 'Save'}
                </button>
            </td>
        </tr>
    )
}

function SettingsPanel({
    role,
    settings,
    clients,
    loading,
    onMaxGamesChange,
    onSaveClient
}: SettingsPanelProps) {
    return (
        <section className="settings-panel">
            <div className="page-heading">
                <h1>Settings</h1>
            </div>
            {loading ? (
                <p className="muted">Loading…</p>
            ) : role === 'admin' ? (
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Client ID</th>
                                <th>Client Name</th>
                                <th>Current Games</th>
                                <th>Max Games</th>
                                <th>Save</th>
                            </tr>
                        </thead>
                        <tbody>
                            {clients.map(client => (
                                <ClientLimitRow
                                    key={client.id}
                                    client={client}
                                    maxGames={client.maxGames}
                                    onMaxGamesChange={onMaxGamesChange}
                                    onSave={onSaveClient}
                                />
                            ))}
                            {clients.length === 0 && (
                                <tr>
                                    <td className="empty-table" colSpan={5}>No clients found.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            ) : settings ? (
                <div className="panel settings-details">
                    <div className="settings-row">
                        <span>Username</span>
                        <strong>{settings.username}</strong>
                    </div>
                    <div className="settings-row">
                        <span>Client</span>
                        <strong>{settings.clientName}</strong>
                    </div>
                    <div className="settings-row">
                        <span>Current games</span>
                        <strong>{settings.currentGames}</strong>
                    </div>
                    <div className="settings-row">
                        <span>Maximum games</span>
                        <strong>{settings.maxGames}</strong>
                    </div>
                </div>
            ) : <p className="muted">Settings are unavailable.</p>}
        </section>
    )
}

export default SettingsPanel

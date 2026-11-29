import type { ScanMode } from '../types/game'

interface ScanControlsProps {
    status: string
    mode: ScanMode | null
    busy: boolean
    cancelling: boolean
    onCancel: () => void
}

function ScanControls({
    status,
    mode,
    busy,
    cancelling,
    onCancel
}: ScanControlsProps) {
    return (
        <>
            {status && <p role="status">{status}</p>}

            {busy && mode === 'full' && (
                <button onClick={onCancel} disabled={cancelling}>
                    Cancel Full Scan
                </button>
            )}
        </>
    )
}

export default ScanControls

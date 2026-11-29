import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'
import { useState, type ReactNode } from 'react'

/**
 * Asks before an action that cannot be undone. A destructive confirm button
 * is outlined in red, never filled: per the design system, a destructive
 * action is never the most visible button. A final but harmless step
 * (marking an order delivered) passes `danger={false}` for a normal button.
 */
export function ConfirmDialog({ open, title, children, confirmLabel, onConfirm, onClose, error, danger = true }: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => Promise<void>
  onClose: () => void
  error?: string | null
  danger?: boolean
}) {
  const [running, setRunning] = useState(false)

  async function confirm() {
    setRunning(true)
    try {
      await onConfirm()
    } finally {
      setRunning(false)
    }
  }

  return (
    <Dialog open={open} onClose={running ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <DialogContentText component="div">{children}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="outlined" color="secondary" onClick={onClose} disabled={running}>Annuler</Button>
        {danger
          ? <Button variant="outlined" color="error" onClick={confirm} loading={running}>{confirmLabel}</Button>
          : <Button variant="contained" onClick={confirm} loading={running}>{confirmLabel}</Button>}
      </DialogActions>
    </Dialog>
  )
}

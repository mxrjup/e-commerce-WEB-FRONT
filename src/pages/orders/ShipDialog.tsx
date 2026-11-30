import { TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { errorMessage } from '../../api/errors'
import { FormDialog } from '../../components/FormDialog'
import type { AdminOrder } from './api'

const CONFLICT = 'Cette commande a changé de statut entre-temps : rechargez la page.'

/**
 * Expedie une commande : transporteur et numero de suivi, obligatoires sauf en retrait magasin.
 * Le client recoit alors la notification et l'e-mail « Commande expédiée ».
 */
export function ShipDialog({ order, onClose, onShip }: {
  order: AdminOrder
  onClose: () => void
  onShip: (carrier: string, trackingNumber: string) => Promise<void>
}) {
  const pickup = order.deliveryMode === 'CLICK_AND_COLLECT'
  const [carrier, setCarrier] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [touched, setTouched] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const carrierMissing = !pickup && carrier.trim() === ''
  const trackingMissing = !pickup && trackingNumber.trim() === ''

  async function submit(): Promise<boolean> {
    setTouched(true)
    if (carrierMissing || trackingMissing) return false
    try {
      await onShip(carrier.trim(), trackingNumber.trim())
      return true
    } catch (e) {
      setFailure(errorMessage(e, [], CONFLICT))
      return false
    }
  }

  return (
    <FormDialog open title={`Expédier ${order.orderNumber}`} submitLabel="Expédier" onClose={onClose} onSubmit={submit} error={failure}>
      <Typography variant="body2" color="text.secondary">
        {pickup
          ? 'Retrait en magasin : le transporteur et le numéro de suivi sont facultatifs.'
          : 'Le client reçoit une notification et un e-mail avec ces informations.'}
      </Typography>
      <TextField
        label="Transporteur"
        placeholder="Colissimo, Chronopost, Mondial Relay…"
        value={carrier}
        onChange={(event) => setCarrier(event.target.value)}
        required={!pickup}
        error={touched && carrierMissing}
        helperText={touched && carrierMissing ? 'Indiquez le transporteur.' : ' '}
        slotProps={{ htmlInput: { maxLength: 100 } }}
        autoFocus
      />
      <TextField
        label="Numéro de suivi"
        value={trackingNumber}
        onChange={(event) => setTrackingNumber(event.target.value)}
        required={!pickup}
        error={touched && trackingMissing}
        helperText={touched && trackingMissing ? 'Indiquez le numéro de suivi.' : ' '}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
    </FormDialog>
  )
}

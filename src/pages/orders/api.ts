import { json, type Api } from '../../api/useApi'

export type OrderStatus = 'NEW' | 'IN_PREPARATION' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'

export type OrderItem = {
  id: number
  variantId: number
  designation: string
  unitPriceExclTax: number
  vatRate: number
  quantity: number
  subTotalExclTax: number
  subTotalInclTax: number
}

/** The delivery address copied into the order at checkout. */
export type ShippingAddress = {
  recipient: string | null
  street: string | null
  complement: string | null
  zipCode: string
  city: string
  country: string
}

export type AdminOrder = {
  id: number
  orderNumber: string
  userId: number
  status: OrderStatus
  deliveryMode: string
  shippingAddressId: number | null
  /** Null for orders placed before the address was copied into the order. */
  shippingAddress?: ShippingAddress | null
  /** Filled when the order is shipped; may stay empty for a store pickup. */
  carrier?: string | null
  trackingNumber?: string | null
  totalExclTax: number
  totalInclTax: number
  createdAt: string
  items: OrderItem[]
}

export const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: 'NEW', label: 'Nouvelle' },
  { value: 'IN_PREPARATION', label: 'En préparation' },
  { value: 'SHIPPED', label: 'Expédiée' },
  { value: 'DELIVERED', label: 'Livrée' },
  { value: 'CANCELLED', label: 'Annulée' },
]

export function orderStatusPresentation(status: OrderStatus) {
  switch (status) {
    case 'SHIPPED':
    case 'DELIVERED':
      return { label: ORDER_STATUSES.find((item) => item.value === status)?.label ?? status, tone: 'ok' as const }
    case 'CANCELLED':
      return { label: 'Annulée', tone: 'danger' as const }
    default:
      return { label: ORDER_STATUSES.find((item) => item.value === status)?.label ?? status, tone: 'neutral' as const }
  }
}

export function deliveryModeLabel(mode: string | null): string {
  const labels: Record<string, string> = {
    STANDARD: 'Standard',
    EXPRESS: 'Express',
    CLICK_AND_COLLECT: 'Retrait magasin',
    RELAY_POINT: 'Relais',
  }
  return mode ? (labels[mode] ?? mode) : '—'
}

/** The lines of the address as written on a parcel, empty ones left out. */
export function addressLines(address: ShippingAddress): string[] {
  return [address.recipient, address.street, address.complement, `${address.zipCode} ${address.city}`, address.country]
    .filter((line): line is string => Boolean(line && line.trim()))
}

export function ordersApi(api: Api) {
  return {
    list: (params: { status?: OrderStatus; userId?: number; from?: string; to?: string }) => {
      const query = new URLSearchParams()
      if (params.status) query.set('status', params.status)
      if (params.userId) query.set('userId', String(params.userId))
      if (params.from) query.set('from', params.from)
      if (params.to) query.set('to', params.to)
      const suffix = query.size > 0 ? `?${query.toString()}` : ''
      return api<AdminOrder[]>(`/api/admin/orders${suffix}`)
    },
    get: (id: number) => api<AdminOrder>(`/api/admin/orders/${id}`),
    /** Expedie une commande en preparation, ou marque livree une commande expediee. */
    changeStatus: (id: number, change: { status: 'SHIPPED' | 'DELIVERED'; carrier?: string; trackingNumber?: string }) =>
      api<AdminOrder>(`/api/admin/orders/${id}/status`, json('PATCH', change)),
  }
}

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../routes'
import { fakeApi, on } from '../../test/fakeApi'
import { fakeAuth, renderRoutes } from '../../test/renderWithAuth'

const ORDERS = '/api/admin/orders'

const orders = [
  {
    id: 12,
    orderNumber: 'CMD-2026-000012',
    userId: 7,
    status: 'IN_PREPARATION',
    deliveryMode: 'EXPRESS',
    shippingAddressId: 21,
    shippingAddress: {
      recipient: 'Wassim Ben Nacef',
      street: '4 place albert 1er',
      complement: null,
      zipCode: '34090',
      city: 'Montpellier',
      country: 'France',
    },
    totalExclTax: 100,
    totalInclTax: 120,
    createdAt: '2026-11-18T10:30:00Z',
    items: [
      {
        id: 31,
        variantId: 4,
        designation: 'Clavier mécanique — Noir',
        unitPriceExclTax: 83.3333,
        vatRate: 20,
        quantity: 1,
        subTotalExclTax: 83.3333,
        subTotalInclTax: 100,
      },
    ],
  },
  {
    id: 11,
    orderNumber: 'CMD-2026-000011',
    userId: 8,
    status: 'DELIVERED',
    deliveryMode: 'STANDARD',
    shippingAddressId: 22,
    totalExclTax: 50,
    totalInclTax: 60,
    createdAt: '2026-11-17T09:00:00Z',
    items: [],
  },
]

function open(url = '/orders') {
  return renderRoutes(routes(), url, fakeAuth(['collaborator']))
}

describe('O13 — back-office des commandes', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows statuses and filters the order list', async () => {
    const api = fakeApi(on('GET', ORDERS, 200, orders))
    open()

    expect(await screen.findByRole('rowheader', { name: /CMD-2026-000012/ })).toBeInTheDocument()
    expect(screen.getByText('En préparation')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Rechercher' }), '000011')
    expect(screen.getByRole('rowheader', { name: /CMD-2026-000011/ })).toBeInTheDocument()
    expect(screen.queryByText('CMD-2026-000012')).not.toBeInTheDocument()

    expect(api.calls.filter((call) => call.method === 'GET')).toEqual([
      { method: 'GET', path: ORDERS, body: undefined },
    ])
  })

  it('opens the complete order detail and goes back', async () => {
    fakeApi(
      on('GET', `${ORDERS}/12`, 200, orders[0]),
    )
    open('/orders/12')

    expect(await screen.findByRole('heading', { name: 'CMD-2026-000012' })).toBeInTheDocument()
    expect(screen.getByText('Clavier mécanique — Noir')).toBeInTheDocument()
    expect(screen.getByText('#4')).toBeInTheDocument()
    expect(screen.getByText('120,00 €')).toBeInTheDocument()
    expect(screen.getByText('20,00 %')).toBeInTheDocument()
    const address = screen.getByLabelText('Adresse de livraison')
    expect(within(address).getByText('Wassim Ben Nacef')).toBeInTheDocument()
    expect(within(address).getByText('4 place albert 1er')).toBeInTheDocument()
    expect(within(address).getByText('34090 Montpellier')).toBeInTheDocument()
    expect(within(address).getByText('France')).toBeInTheDocument()
    expect(screen.queryByText('#21')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'Commandes' }))
    expect(await screen.findByRole('heading', { name: 'Commandes' })).toBeInTheDocument()
  })

  it('ships an order with carrier and tracking number, then marks it delivered', async () => {
    let current: Record<string, unknown> = { ...orders[0] }
    const api = fakeApi((call) => {
      if (call.method === 'GET' && call.path === `${ORDERS}/12`) return { status: 200, body: current }
      if (call.method === 'PATCH' && call.path === `${ORDERS}/12/status`) {
        current = { ...current, ...(call.body as object) }
        return { status: 200, body: current }
      }
      return undefined
    })
    open('/orders/12')

    await userEvent.click(await screen.findByRole('button', { name: 'Expédier' }))
    const dialog = screen.getByRole('dialog', { name: 'Expédier CMD-2026-000012' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Expédier' }))
    expect(within(dialog).getByText('Indiquez le transporteur.')).toBeInTheDocument()
    expect(api.calls.some((call) => call.method === 'PATCH')).toBe(false)

    await userEvent.type(within(dialog).getByRole('textbox', { name: /Transporteur/ }), 'Chronopost')
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Numéro de suivi/ }), 'XY123')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Expédier' }))

    expect(await screen.findByText('XY123')).toBeInTheDocument()
    expect(screen.getByText('Chronopost')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Marquer livrée' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Marquer livrée' }))
    expect(await screen.findByText('CMD-2026-000012 est livrée.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Marquer livrée' })).not.toBeInTheDocument())

    expect(api.calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([
      { status: 'SHIPPED', carrier: 'Chronopost', trackingNumber: 'XY123' },
      { status: 'DELIVERED' },
    ])
  })

  it('shows the customer name, e-mail and a link to the customer page (audit A-22)', async () => {
    fakeApi(
      on('GET', `${ORDERS}/12`, 200, orders[0]),
      (call) => call.path.startsWith('/api/admin/users?')
        ? { status: 200, body: { content: [{ id: 7, authProviderId: 's', email: 'camille@shop.test', firstName: 'Camille', lastName: 'Durand', phone: null }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }
        : undefined,
    )
    open('/orders/12')

    expect(await screen.findByText('Camille Durand')).toBeInTheDocument()
    expect(screen.getByText('camille@shop.test')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir la fiche client' })).toHaveAttribute('href', '/customers/7')
  })

  it('shows the address number of an order placed before addresses were copied', async () => {
    fakeApi(on('GET', `${ORDERS}/11`, 200, orders[1]))
    open('/orders/11')

    expect(await screen.findByRole('heading', { name: 'CMD-2026-000011' })).toBeInTheDocument()
    expect(screen.getByText('#22')).toBeInTheDocument()
  })

  it('shows a load failure with retry', async () => {
    let fail = true
    fakeApi((call) => call.path === ORDERS
      ? (fail ? { status: 503, body: { message: 'Service unavailable' } } : { status: 200, body: orders })
      : undefined)
    open()

    expect(await screen.findByText(/ne répond pas pour le moment/)).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('rowheader', { name: /CMD-2026-000012/ })).toBeInTheDocument()
  })

  it('requests the selected status from the API', async () => {
    const api = fakeApi(on('GET', `${ORDERS}?status=SHIPPED`, 200, []))
    open()

    await userEvent.click(await screen.findByRole('combobox', { name: 'Statut' }))
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Expédiée' }))

    await screen.findByText('Aucune commande pour ce filtre.')
    expect(api.calls.filter((call) => call.method === 'GET')).toEqual([
      { method: 'GET', path: ORDERS, body: undefined },
      { method: 'GET', path: `${ORDERS}?status=SHIPPED`, body: undefined },
    ])
  })
})

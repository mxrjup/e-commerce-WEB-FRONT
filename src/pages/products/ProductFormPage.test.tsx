import { screen, waitFor, within } from '@testing-library/react'
import userEventLib from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { routes } from '../../routes'
import { fakeApi, on } from '../../test/fakeApi'
import { fakeAuth, renderRoutes } from '../../test/renderWithAuth'
import { PRODUCTS, unitPriceInclTax, type AdminVariant, type ProductDetail, type ProductSummary } from './api'

// Sans delai entre les touches : ces tests remplissent toute une fiche, et les petits delais
// s'additionnaient jusqu'a depasser le temps imparti sur une machine chargee.
const userEvent = userEventLib.setup({ delay: null })

const variant: AdminVariant = {
  id: 11, sku: 'LOGI-G915TKL-AZ-NOI', designation: 'Logitech G915 TKL - Noir, AZERTY',
  purchasePriceExclTax: 120, salePriceExclTax: 199, discountPriceExclTax: 149.99, ecoTax: 0.42, weightKg: 0.8,
  stock: 8, alertThreshold: 2, lowStock: false,
  values: [{ attributeId: 1, attribute: 'Couleur', valueId: 1, value: 'Noir' }, { attributeId: 2, attribute: 'Layout clavier', valueId: 5, value: 'AZERTY' }],
  images: [],
}

const g915: ProductDetail = {
  id: 2, title: 'Logitech G915 TKL', slug: 'logitech-g915-tkl', description: '<p>Clavier mécanique sans fil.</p>',
  status: 'PUBLIE', brand: { id: 3, name: 'Logitech' }, category: { id: 7, name: 'Claviers' },
  vatRate: { id: 1, label: 'Taux normal', rate: 20 }, universes: [{ id: 1, name: 'Gaming' }],
  specifications: [{ key: 'Switches', value: 'GL Tactile' }, { key: 'Garantie', value: '2 ans' }],
  variants: [variant], accessories: [], createdAt: '2026-11-19T11:00:00Z', updatedAt: '2026-11-20T09:15:00Z',
}
const draft: ProductDetail = { ...g915, id: 4, title: 'Clavier Écho K2', slug: 'clavier-echo-k2', status: 'BROUILLON', variants: [] }

const references = [
  on('GET', '/api/admin/catalog/brands', 200, [
    { id: 3, name: 'Logitech', slug: 'logitech', description: null, logoUrl: null },
    { id: 4, name: 'Corsair', slug: 'corsair', description: null, logoUrl: null },
  ]),
  on('GET', '/api/admin/catalog/categories', 200, [
    { id: 1, name: 'Périphériques', slug: 'peripheriques', description: null, parentId: null, position: 0 },
    { id: 7, name: 'Claviers', slug: 'claviers', description: null, parentId: 1, position: 0 },
  ]),
  on('GET', '/api/admin/catalog/universes', 200, [
    { id: 1, name: 'Gaming', slug: 'gaming', description: null, imageUrl: null, position: 0 },
    { id: 2, name: 'Télétravail', slug: 'teletravail', description: null, imageUrl: null, position: 1 },
  ]),
  on('GET', '/api/admin/catalog/vat-rates', 200, [
    { id: 1, label: 'Taux normal', rate: 20, defaultRate: true },
    { id: 3, label: 'Taux réduit', rate: 5.5, defaultRate: false },
  ]),
  on('GET', '/api/admin/catalog/specification-keys?categoryId=7', 200, ['Switches', 'Connectique', 'Garantie']),
  on('GET', '/api/admin/catalog/specification-keys?categoryId=1', 200, []),
]

function open(url: string) {
  return renderRoutes(routes(), url, fakeAuth(['collaborator']))
}

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('the product form (C16)', () => {
  // La fiche est chargee a part, avec son editeur : la charger une fois ici, hors du temps du premier test.
  beforeAll(async () => {
    await import('./ProductFormPage')
  }, 60_000)

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('creates a draft: trimmed fields, the default rate, the slug left to the service', async () => {
    const api = fakeApi(
      on('POST', PRODUCTS, 201, { ...draft, id: 42 }),
      on('GET', `${PRODUCTS}/42`, 200, { ...draft, id: 42 }),
      ...references,
    )
    open('/products/nouveau')

    await userEvent.type(await screen.findByRole('textbox', { name: 'Titre' }), '  Clavier Écho K2 ')
    expect(screen.getByText('Laissé vide, il sera « clavier-echo-k2 ».')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'TVA' })).toHaveTextContent('Taux normal (20,00 %)')
    await choose('Marque', 'Logitech')
    await choose('Catégorie', 'Périphériques › Claviers')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une caractéristique' }))
    await userEvent.type(screen.getByRole('combobox', { name: 'Clé 1' }), 'Garantie')
    await userEvent.type(screen.getByRole('textbox', { name: 'Valeur 1' }), ' 2 ans ')
    await userEvent.click(screen.getByRole('button', { name: 'Créer le produit' }))

    expect(await screen.findByText('Produit créé, en brouillon.')).toBeInTheDocument()
    expect(api.writes()).toEqual([{
      method: 'POST', path: PRODUCTS, body: {
        title: 'Clavier Écho K2', slug: null, description: null, brandId: 3, categoryId: 7, vatRateId: 1,
        universeIds: [], specifications: [{ key: 'Garantie', value: '2 ans' }],
      },
    }])
    // On arrive sur l'adresse du produit cree, qui recharge sa fiche, prete pour ses variantes.
    await waitFor(() => expect(api.calls.some((call) => call.method === 'GET' && call.path === `${PRODUCTS}/42`)).toBe(true))
    expect(await screen.findByRole('heading', { name: 'Clavier Écho K2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    // Le plus long de la suite : une douzaine d'etapes, de la fiche vide jusqu'au produit recharge.
  }, 30_000)

  it('says what is missing next to each field, without calling the API', async () => {
    const api = fakeApi(...references)
    open('/products/nouveau')

    await userEvent.click(await screen.findByRole('button', { name: 'Créer le produit' }))

    expect(screen.getByText('Ce champ est obligatoire.')).toBeInTheDocument()
    expect(screen.getByText('Choisissez une marque.')).toBeInTheDocument()
    expect(screen.getByText('Choisissez une catégorie.')).toBeInTheDocument()
    expect(screen.getByText(/Le formulaire contient des erreurs/)).toBeInTheDocument()
    expect(api.writes()).toEqual([])
  })

  it('edits a sheet: saves the whole specification list, in its new order', async () => {
    const api = fakeApi(
      on('PUT', `${PRODUCTS}/2`, 200, { ...g915, title: 'Logitech G915 TKL Lightspeed' }),
      on('GET', `${PRODUCTS}/2`, 200, g915),
      ...references,
    )
    open('/products/2')

    const title = await screen.findByRole('textbox', { name: 'Titre' })
    expect(title).toHaveValue('Logitech G915 TKL')
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveTextContent('Clavier mécanique sans fil.')
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()

    await userEvent.type(title, ' Lightspeed')
    await userEvent.click(screen.getByRole('button', { name: 'Monter la caractéristique 2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Produit enregistré.')).toBeInTheDocument()
    expect(api.writes()[0].body).toEqual({
      title: 'Logitech G915 TKL Lightspeed', slug: 'logitech-g915-tkl', description: '<p>Clavier mécanique sans fil.</p>',
      brandId: 3, categoryId: 7, vatRateId: 1, universeIds: [1],
      specifications: [{ key: 'Garantie', value: '2 ans' }, { key: 'Switches', value: 'GL Tactile' }],
    })
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })

  it('suggests the keys of the category, and refuses a key used twice', async () => {
    const api = fakeApi(on('GET', `${PRODUCTS}/2`, 200, g915), ...references)
    open('/products/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Ajouter une caractéristique' }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Clé 3' }))
    // Les cles deja sur la fiche ne sont plus proposees.
    expect(await screen.findByRole('option', { name: 'Connectique' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Switches' })).not.toBeInTheDocument()

    await userEvent.type(screen.getByRole('combobox', { name: 'Clé 3' }), 'garantie')
    await userEvent.type(screen.getByRole('textbox', { name: 'Valeur 3' }), '3 ans')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(screen.getByText('« garantie » est déjà dans la liste.')).toBeInTheDocument()
    expect(api.writes()).toEqual([])
  })

  it('shows each variant with its price including VAT, at the rate chosen', async () => {
    fakeApi(on('GET', `${PRODUCTS}/2`, 200, g915), ...references)
    open('/products/2')

    const table = await screen.findByRole('table', { name: 'Variantes' })
    const row = within(table).getByRole('rowheader', { name: /Noir, AZERTY/ }).closest('tr')!
    // (149,99 + 0,42) x 1,20 = 180,49 : remise et ecotaxe comprises, comme le calcule catalog-service.
    expect(within(row).getByText(/180,49\s€/)).toBeInTheDocument()

    await choose('TVA', 'Taux réduit (5,50 %)')
    expect(within(row).getByText(/158,68\s€/)).toBeInTheDocument()
  })

  it('refuses to publish a draft without variant, and says why', async () => {
    fakeApi(on('GET', `${PRODUCTS}/5`, 200, { ...draft, id: 5 }), ...references)
    open('/products/5')
    expect(await screen.findByRole('button', { name: 'Publier' })).toBeDisabled()
    expect(screen.getByText(/Pas encore publiable/)).toBeInTheDocument()
  })

  it('publishes a draft with a variant, and waits for unsaved changes first', async () => {
    const api = fakeApi(
      on('PUT', `${PRODUCTS}/4/status`, 200, { ...draft, variants: [variant], status: 'PUBLIE' }),
      on('GET', `${PRODUCTS}/4`, 200, { ...draft, variants: [variant] }),
      ...references,
    )
    open('/products/4')

    const title = await screen.findByRole('textbox', { name: 'Titre' })
    await userEvent.type(title, '!')
    expect(screen.getByRole('button', { name: 'Publier' })).toBeDisabled()
    expect(screen.getByText(/Enregistrez d’abord vos modifications/)).toBeInTheDocument()
    await userEvent.type(title, '{Backspace}')

    await userEvent.click(screen.getByRole('button', { name: 'Publier' }))
    expect(await screen.findByText('Produit publié : il est en vente.')).toBeInTheDocument()
    expect(api.writes()).toEqual([{ method: 'PUT', path: `${PRODUCTS}/4/status`, body: { status: 'PUBLIE' } }])
    const status = screen.getByRole('region', { name: 'Statut' })
    expect(within(status).getByText('Publié')).toBeInTheDocument()
    expect(within(status).getByRole('button', { name: 'Archiver' })).toBeInTheDocument()
    expect(within(status).queryByRole('button', { name: /Supprimer/ })).not.toBeInTheDocument()
  })

  it('deletes a draft after confirmation, and goes back to the list', async () => {
    const api = fakeApi(
      on('DELETE', `${PRODUCTS}/4`, 204),
      on('GET', `${PRODUCTS}/4`, 200, draft),
      (call) => (call.path.startsWith(`${PRODUCTS}?`) ? { status: 200, body: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } } : undefined),
      ...references,
    )
    open('/products/4')

    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer le brouillon' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }))

    expect(await screen.findByText('Brouillon supprimé.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Produits' })).toBeInTheDocument()
    expect(api.writes()).toEqual([{ method: 'DELETE', path: `${PRODUCTS}/4`, body: undefined }])
  })

  it('asks before leaving with unsaved changes', async () => {
    fakeApi(
      on('GET', `${PRODUCTS}/2`, 200, g915),
      (call) => (call.path.startsWith(`${PRODUCTS}?`) ? { status: 200, body: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } } : undefined),
      ...references,
    )
    open('/products/2')

    await userEvent.type(await screen.findByRole('textbox', { name: 'Titre' }), ' modifié')
    await userEvent.click(screen.getByRole('link', { name: 'Produits' }))
    const dialog = await screen.findByRole('dialog', { name: 'Quitter sans enregistrer ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('Logitech G915 TKL modifié')

    await userEvent.click(screen.getByRole('link', { name: 'Produits' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Quitter' }))
    expect(await screen.findByRole('heading', { name: 'Produits' })).toBeInTheDocument()
  })

  it('tells in French why the service refused, and keeps what was typed', async () => {
    fakeApi(
      on('PUT', `${PRODUCTS}/2`, 409, { status: 409, message: "A product with slug 'corsair-k70-rgb-pro' already exists" }),
      on('GET', `${PRODUCTS}/2`, 200, g915),
      ...references,
    )
    open('/products/2')

    const slug = await screen.findByRole('textbox', { name: 'Slug' })
    await userEvent.clear(slug)
    await userEvent.type(slug, 'corsair-k70-rgb-pro')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText(/Le slug « corsair-k70-rgb-pro » est déjà pris par un autre produit/)).toBeInTheDocument()
    expect(slug).toHaveValue('corsair-k70-rgb-pro')
  })

  it('says so when the product does not exist', async () => {
    fakeApi(on('GET', `${PRODUCTS}/99`, 404, { status: 404, message: 'Product 99 not found' }), ...references)
    open('/products/99')

    expect(await screen.findByText(/Ce produit n’existe pas, ou plus/)).toBeInTheDocument()
  })
})

/** A row of the product list, as the picker of accessories receives it. */
function summary(id: number, title: string, status: ProductSummary['status'] = 'PUBLIE'): ProductSummary {
  return {
    id, title, slug: `produit-${id}`, status, brand: { id: 3, name: 'Logitech' }, category: { id: 7, name: 'Claviers' },
    variantCount: 1, priceFromExclTax: 49.9, totalStock: 10, lowStock: false, updatedAt: '2026-11-20T09:15:00Z',
  }
}

/**
 * The product list searched by the picker: the titles containing the text
 * typed, like catalog-service. The product itself and an accessory already
 * chosen are in the answer: the screen must leave them out.
 */
function searchable(...products: ProductSummary[]) {
  return (call: { method: string; path: string }) => {
    if (call.method !== 'GET' || !call.path.startsWith(`${PRODUCTS}?`)) return undefined
    const search = (new URLSearchParams(call.path.split('?')[1]).get('search') ?? '').toLowerCase()
    const content = products.filter((product) => product.title.toLowerCase().includes(search))
    return { status: 200, body: { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 } }
  }
}

const withAccessories: ProductDetail = {
  ...g915,
  accessories: [{ id: 21, name: 'Logitech G Pro X Superlight' }, { id: 22, name: 'Tapis Logitech G640' }],
}
const catalog = searchable(
  summary(2, 'Logitech G915 TKL'), summary(21, 'Logitech G Pro X Superlight'),
  summary(23, 'Logitech G435 casque', 'BROUILLON'), summary(24, 'Repose-poignet Logitech'),
)

describe('the accessories of a product', () => {
  beforeAll(async () => {
    await import('./ProductFormPage')
  }, 60_000)

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows the accessories the product already has, and nothing to save yet', async () => {
    fakeApi(on('GET', `${PRODUCTS}/2`, 200, withAccessories), ...references)
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    const list = within(section).getByRole('list', { name: 'Accessoires choisis' })
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Logitech G Pro X Superlight', 'Tapis Logitech G640'])
    expect(within(section).getByText(/Maximum 8/)).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Enregistrer les accessoires' })).toBeDisabled()
  })

  it('says when there is none', async () => {
    fakeApi(on('GET', `${PRODUCTS}/2`, 200, g915), ...references)
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    expect(within(section).getByText('Aucun accessoire pour l’instant.')).toBeInTheDocument()
  })

  it('adds one through the picker, which leaves out the product itself and those already chosen, and sends the whole list', async () => {
    const updated = {
      ...withAccessories,
      accessories: [...withAccessories.accessories, { id: 23, name: 'Logitech G435 casque' }].sort((a, b) => a.name.localeCompare(b.name)),
    }
    const api = fakeApi(on('PUT', `${PRODUCTS}/2/accessories`, 200, updated), on('GET', `${PRODUCTS}/2`, 200, withAccessories), catalog, ...references)
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    await userEvent.type(within(section).getByRole('combobox', { name: 'Ajouter un accessoire' }), 'logitech g')
    const option = await screen.findByRole('option', { name: /Logitech G435 casque/ })
    // Un brouillon est propose, mais on le dit : il n'apparaitra pas dans la boutique tant qu'il n'est pas publie.
    expect(option).toHaveTextContent('Brouillon')
    expect(screen.queryByRole('option', { name: /G915/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Superlight/ })).not.toBeInTheDocument()

    await userEvent.click(option)
    expect(within(section).getByRole('combobox', { name: 'Ajouter un accessoire' })).toHaveValue('')
    expect(within(section).getByText('Logitech G435 casque')).toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Enregistrer les accessoires' }))

    expect(await screen.findByText('Accessoires enregistrés.')).toBeInTheDocument()
    // Toute la liste part, pas seulement l'ajout ; l'ordre n'a pas d'importance, le service trie par nom.
    expect(api.writes()).toEqual([{ method: 'PUT', path: `${PRODUCTS}/2/accessories`, body: { productIds: expect.any(Array) } }])
    expect((api.writes()[0].body as { productIds: number[] }).productIds.toSorted()).toEqual([21, 22, 23])
    expect(within(section).getByRole('button', { name: 'Enregistrer les accessoires' })).toBeDisabled()
    // La fiche elle-meme n'a pas bouge : son bouton reste grise.
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })

  it('removes one', async () => {
    const api = fakeApi(
      on('PUT', `${PRODUCTS}/2/accessories`, 200, { ...withAccessories, accessories: [{ id: 22, name: 'Tapis Logitech G640' }] }),
      on('GET', `${PRODUCTS}/2`, 200, withAccessories),
      ...references,
    )
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    await userEvent.click(within(section).getByRole('button', { name: 'Retirer Logitech G Pro X Superlight' }))
    expect(within(section).queryByText('Logitech G Pro X Superlight')).not.toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Enregistrer les accessoires' }))

    expect(await screen.findByText('Accessoires enregistrés.')).toBeInTheDocument()
    expect(api.writes()).toEqual([{ method: 'PUT', path: `${PRODUCTS}/2/accessories`, body: { productIds: [22] } }])
  })

  it('shows why the service refused, and keeps the choice', async () => {
    fakeApi(
      on('PUT', `${PRODUCTS}/2/accessories`, 400, { status: 400, message: 'Unknown products: [24]' }),
      on('GET', `${PRODUCTS}/2`, 200, g915),
      catalog,
      ...references,
    )
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    await userEvent.type(within(section).getByRole('combobox', { name: 'Ajouter un accessoire' }), 'repose')
    await userEvent.click(await screen.findByRole('option', { name: /Repose-poignet Logitech/ }))
    await userEvent.click(within(section).getByRole('button', { name: 'Enregistrer les accessoires' }))

    expect(await within(section).findByText('Un des accessoires choisis n’existe plus : rechargez la page.')).toBeInTheDocument()
    expect(within(section).getByText('Repose-poignet Logitech')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Enregistrer les accessoires' })).toBeEnabled()
  })

  it('stops at 8', async () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({ id: 30 + index, name: `Accessoire ${index + 1}` }))
    fakeApi(on('GET', `${PRODUCTS}/2`, 200, { ...g915, accessories: eight }), ...references)
    open('/products/2')

    const section = await screen.findByRole('region', { name: 'Accessoires associés' })
    expect(within(section).getByRole('combobox', { name: 'Ajouter un accessoire' })).toBeDisabled()
    expect(within(section).getByText(/Maximum atteint/)).toBeInTheDocument()
  })

  it('is not on the creation page: a new product has nothing to attach them to', async () => {
    fakeApi(...references)
    open('/products/nouveau')

    expect(await screen.findByRole('textbox', { name: 'Titre' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Accessoires associés' })).not.toBeInTheDocument()
  })
})

describe('the price including VAT', () => {
  it('rounds like catalog-service, to the cent', () => {
    expect(unitPriceInclTax({ ...variant, discountPriceExclTax: 74.9, ecoTax: null }, 20)).toBe(89.88)
    // 10,10 x 5,5 % = 0,5555 : la TVA s'arrondit a 0,56, comme RoundingMode.HALF_UP, et 10,05 donne 0,55.
    expect(unitPriceInclTax({ ...variant, discountPriceExclTax: null, salePriceExclTax: 10.1, ecoTax: null }, 5.5)).toBe(10.66)
    expect(unitPriceInclTax({ ...variant, discountPriceExclTax: null, salePriceExclTax: 10.05, ecoTax: null }, 5.5)).toBe(10.6)
    expect(unitPriceInclTax({ ...variant, discountPriceExclTax: null, salePriceExclTax: 0.1, ecoTax: 0.2 }, 0)).toBe(0.3)
  })
})

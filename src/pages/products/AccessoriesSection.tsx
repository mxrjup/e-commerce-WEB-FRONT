import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import {
  Alert, Autocomplete, Box, Button, IconButton, List, ListItem, ListItemText, Stack, TextField, Tooltip, Typography,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { errorMessage } from '../../api/errors'
import { json, useApi } from '../../api/useApi'
import { useNotify } from '../../components/Notifications'
import {
  accessoriesPath, MAX_ACCESSORIES, productsPath, statusLabel, type Page, type ProductDetail, type ProductSummary,
  type Reference,
} from './api'
import { accessoryTranslations } from './productForm'
import { Panel } from './ProductPanels'

/** How many products the picker proposes for one search. */
const SUGGESTIONS = 20

/** The answer to one search of the picker: `for` is the text searched, so a late answer is recognised. */
type Suggestions = { for: string; products: ProductSummary[]; error: string | null }

const byName = (a: Reference, b: Reference) => a.name.localeCompare(b.name, 'fr')
const sameIds = (a: Reference[], b: Reference[]) =>
  a.map((item) => item.id).sort((x, y) => x - y).join() === b.map((item) => item.id).sort((x, y) => x - y).join()

/**
 * The accessories of a product: the other products suggested on its shop
 * sheet and in the cart. A list of its own, saved apart from the sheet by
 * PUT /products/{id}/accessories, which replaces it whole. The server sorts
 * them by title: there is no order to manage.
 *
 * @param onSaved receives the product as the service answered it
 */
export function AccessoriesSection({ product, onSaved }: {
  product: ProductDetail
  onSaved: (product: ProductDetail) => void
}) {
  const api = useApi()
  const notify = useNotify()
  // Un service pas encore a jour n'envoie pas le champ : la section reste vide plutot que de planter.
  const [saved, setSaved] = useState<Reference[]>(() => product.accessories ?? [])
  const [chosen, setChosen] = useState<Reference[]>(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null)
  const search = input.trim()

  // La recherche part quand l'utilisateur s'arrete de taper, pas a chaque lettre.
  useEffect(() => {
    if (!open) return
    let current = true
    const timer = setTimeout(() => {
      const path = productsPath({ search, status: null, brandId: null, categoryId: null, sort: 'title', page: 0, size: SUGGESTIONS })
      api<Page<ProductSummary>>(path).then(
        (page) => current && setSuggestions({ for: search, products: page.content, error: null }),
        (e: unknown) => current && setSuggestions({ for: search, products: [], error: errorMessage(e) }),
      )
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, open, search])

  const full = chosen.length >= MAX_ACCESSORIES
  const dirty = !sameIds(chosen, saved)
  const loading = open && suggestions?.for !== search
  const options = loading || !suggestions
    ? []
    : suggestions.products.filter((option) => option.id !== product.id && !chosen.some((item) => item.id === option.id))

  function add(option: ProductSummary | null) {
    if (!option || full || chosen.some((item) => item.id === option.id)) return
    setChosen([...chosen, { id: option.id, name: option.title }].sort(byName))
    setInput('')
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const result = await api<ProductDetail>(accessoriesPath(product.id), json('PUT', { productIds: chosen.map((item) => item.id) }))
      const accessories = result.accessories ?? []
      setSaved(accessories)
      setChosen(accessories)
      onSaved(result)
      notify('Accessoires enregistrés.')
    } catch (e) {
      setError(errorMessage(e, accessoryTranslations))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel title="Accessoires associés">
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          Produits proposés sur la fiche de ce produit et dans le panier. Maximum {MAX_ACCESSORIES}.
        </Typography>

        {chosen.length === 0
          ? <Typography variant="body2" color="text.secondary">Aucun accessoire pour l’instant.</Typography>
          : (
            <List dense disablePadding aria-label="Accessoires choisis">
              {chosen.map((item) => (
                <ListItem
                  key={item.id}
                  disableGutters
                  secondaryAction={(
                    <Tooltip title="Retirer">
                      <IconButton edge="end" aria-label={`Retirer ${item.name}`} onClick={() => setChosen(chosen.filter((other) => other.id !== item.id))}>
                        <DeleteOutlined />
                      </IconButton>
                    </Tooltip>
                  )}
                >
                  <ListItemText primary={item.name} />
                </ListItem>
              ))}
            </List>
          )}

        <Autocomplete
          options={options}
          value={null}
          onChange={(_, option) => add(option)}
          inputValue={input}
          // Apres un choix, MUI remettrait le nom choisi dans le champ : on le vide pour le suivant.
          onInputChange={(_, value, reason) => setInput(reason === 'reset' ? '' : value)}
          open={open}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          // Entree choisit l'option en surbrillance ; sinon, elle enverrait la fiche du produit, dont ce champ fait partie.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          disabled={full || saving}
          // Le service cherche deja : MUI ne refiltre pas ses reponses.
          filterOptions={(all) => all}
          getOptionLabel={(option) => option.title}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          loading={loading}
          loadingText="Recherche…"
          noOptionsText={suggestions?.error ?? 'Aucun autre produit ne correspond.'}
          renderOption={({ key, ...props }, option) => (
            <li key={key} {...props}>
              <Box>
                <Typography variant="body2">{option.title}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {option.brand.name}{option.status !== 'PUBLIE' && ` · ${statusLabel(option.status)}`}
                </Typography>
              </Box>
            </li>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Ajouter un accessoire"
              placeholder="Tapez une partie du nom"
              helperText={full ? 'Maximum atteint : retirez un accessoire pour en ajouter un autre.' : undefined}
            />
          )}
        />

        {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
        <Box>
          <Button variant="contained" loading={saving} disabled={!dirty} onClick={() => void save()}>
            Enregistrer les accessoires
          </Button>
        </Box>
      </Stack>
    </Panel>
  )
}

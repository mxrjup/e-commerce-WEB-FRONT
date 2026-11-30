/** How long a token lives: one year at most, as the MCP service requires (audit A-19, a forgotten token must close). */
export const LIFETIMES = [
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
  { value: '365', label: '1 an' },
  { value: 'date', label: 'Jusqu’à une date…' },
] as const

/** The longest lifetime the MCP service accepts. */
export const MAX_LIFETIME_DAYS = 365

export type Lifetime = (typeof LIFETIMES)[number]['value']

const DAY = 24 * 60 * 60 * 1000

/** A date typed as YYYY-MM-DD, as the end of that day where the admin is. */
function endOfDay(date: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day, 23, 59, 59)
}

/** When the token expires, or null while no date is chosen. */
export function expiryOf(lifetime: Lifetime, date: string, now: number): Date | null {
  if (lifetime === 'date') return date ? endOfDay(date) : null
  return new Date(now + Number(lifetime) * DAY)
}

/** YYYY-MM-DD of a moment, where the admin is: the lower bound of the date field. */
export function localDay(now: number): string {
  const day = new Date(now)
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

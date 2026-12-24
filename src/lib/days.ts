// Días del calendario en hora peninsular (el servidor puede ir en UTC)
export const TIME_ZONE = 'Europe/Madrid'

const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** `YYYY-MM-DD` de un instante en TIME_ZONE */
export const dayOf = (date: Date) => DAY_FORMAT.format(date)

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

/** Instante en que empieza ese día en TIME_ZONE, también con cambio de hora */
export function startOfDay(day: string): Date {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`)
  // El desfase (1 o 2 h) es el que deja la medianoche local en ese mismo día
  for (const hours of [2, 1]) {
    const candidate = new Date(utcMidnight - hours * 3_600_000)
    if (dayOf(candidate) === day) return candidate
  }
  return new Date(utcMidnight)
}

export const dayName = (day: string) => new Intl.DateTimeFormat('es-ES', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long',
}).format(new Date(`${day}T00:00:00Z`)).replace(',', '')

import { escapeMarkdown } from 'discord.js'
import type { Media, PartialDate } from '../api/types.ts'

export const truncate = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text

/** Enlace de markdown con el texto escapado (un `]` en un título lo rompería) */
export const link = (text: string, url: string) => `[${escapeMarkdown(text).replace(/[[\]]/g, '\\$&')}](${url})`

export const number = (value: number) => value.toLocaleString('es-ES')

export function partialDate(date: PartialDate | null): string | null {
  if (!date || (!date.year && !date.month)) return null
  const { year, month, day } = date
  if (!month) return String(year)

  return new Intl.DateTimeFormat('es-ES', {
    timeZone: 'UTC',
    month: 'long',
    ...(day ? { day: 'numeric' } : {}),
    ...(year ? { year: 'numeric' } : {}),
    // Año bisiesto de relleno: el 29 de febrero sin año no debe pasar a marzo
  }).format(new Date(Date.UTC(year ?? 2024, month - 1, day ?? 1)))
}

export const mediaYear = (media: Media) => media.start_date?.year ?? media.season?.year ?? null

export function color(hex: string | null): number {
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0xD75C77
}

/** Junta líneas sin pasar de `max`; si no caben todas, termina con «y N más» */
export function joinLines(lines: string[], max = 4000): string {
  let text = ''
  for (const [index, line] of lines.entries()) {
    const next = text ? `${text}\n${line}` : line
    if (next.length > max) return `${text}\n…y ${lines.length - index} más`
    text = next
  }
  return text
}

// Copia a src/data/labels.json las etiquetas en español de los diccionarios,
// desde la guía para contribuir (apps/contribuir, `npm run valores`).
import { readFileSync, writeFileSync } from 'node:fs'

const source = process.argv[2] ?? new URL('../../contribuir/docs/datos/valores.json', import.meta.url)
const values = JSON.parse(readFileSync(source, 'utf8')) as Record<string, { name: string, label: string }[]>

const GROUPS: Record<string, string[]> = {
  type: ['mediaTypes'],
  format: ['formatsAnime', 'formatsManga', 'formatsSerie'],
  status: ['statusesAnime', 'statusesManga'],
  source: ['sources'],
  genre: ['genres'],
  season: ['seasons'],
  characterRole: ['characterRoles'],
  staffRole: ['staffOccupations'],
}

const labels = Object.fromEntries(Object.entries(GROUPS).map(([group, keys]) => [
  group,
  Object.fromEntries(keys.flatMap((key) => {
    const entries = values[key]
    if (!entries) throw new Error(`Falta «${key}» en valores.json`)
    return entries.map(({ name, label }) => [name, label])
  })),
]))

writeFileSync(new URL('../src/data/labels.json', import.meta.url), JSON.stringify(labels, null, 2) + '\n')

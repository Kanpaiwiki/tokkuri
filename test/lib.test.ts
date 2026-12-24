import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Airing, Media } from '../src/api/types.ts'
import { commands } from '../src/commands/index.ts'
import { scheduleLines } from '../src/commands/schedule.ts'
import { parseId } from '../src/commands/search.ts'
import { addDays, dayOf, startOfDay } from '../src/lib/days.ts'
import { joinLines, link, partialDate } from '../src/lib/format.ts'
import { seasonOf, shiftSeason } from '../src/lib/seasons.ts'

test('un título numérico no se confunde con un id', () => {
  assert.equal(parseId('id:86'), 86)
  assert.equal(parseId('86'), null)
})

test('los días empiezan a medianoche peninsular, también con cambio de hora', () => {
  assert.equal(startOfDay('2026-12-24').toISOString(), '2026-12-23T23:00:00.000Z')
  assert.equal(startOfDay('2026-07-01').toISOString(), '2026-06-30T22:00:00.000Z')
  assert.equal(startOfDay('2026-03-29').toISOString(), '2026-03-28T23:00:00.000Z')
  assert.equal(startOfDay('2026-03-30').toISOString(), '2026-03-29T22:00:00.000Z')
  assert.equal(startOfDay('2026-10-25').toISOString(), '2026-10-24T22:00:00.000Z')
  assert.equal(startOfDay('2026-10-26').toISOString(), '2026-10-25T23:00:00.000Z')
  assert.equal(dayOf(new Date('2026-12-31T23:30:00Z')), '2027-01-01')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

test('temporadas: hora peninsular y cambio de año', () => {
  assert.deepEqual(seasonOf(new Date('2026-12-24T12:00:00Z')), { name: 'FALL', year: 2026 })
  assert.deepEqual(seasonOf(new Date('2026-12-31T23:30:00Z')), { name: 'WINTER', year: 2027 })
  assert.deepEqual(shiftSeason({ name: 'FALL', year: 2026 }, 1), { name: 'WINTER', year: 2027 })
  assert.deepEqual(shiftSeason({ name: 'WINTER', year: 2026 }, -1), { name: 'FALL', year: 2025 })
})

test('fechas parciales', () => {
  assert.equal(partialDate({ year: 2023, month: 9, day: 29 }), '29 de septiembre de 2023')
  assert.equal(partialDate({ year: null, month: 2, day: 29 }), '29 de febrero')
  assert.equal(partialDate({ year: 2027, month: null, day: null }), '2027')
  assert.equal(partialDate({ year: null, month: null, day: null }), null)
})

test('los títulos no rompen el markdown', () => {
  assert.equal(link('[Oshi no Ko]', 'https://x.test'), '[\\[Oshi no Ko\\]](https://x.test)')
})

test('las listas largas se cortan diciendo cuántas faltan', () => {
  assert.equal(joinLines(['aaa', 'bbb', 'ccc'], 8), 'aaa\nbbb\n…y 1 más')
})

test('los episodios que salen a la vez van en una línea', () => {
  const media = { id: 1, title: { romaji: 'X' }, url: 'https://x.test' } as Media
  const airing = (episode: number, airing_at: string) => ({ id: episode, episode, airing_at, has_aired: false, media }) as Airing
  assert.deepEqual(scheduleLines([
    airing(1, '2026-12-24T10:00:00Z'), airing(2, '2026-12-24T10:00:00Z'), airing(3, '2026-12-24T12:00:00Z'),
  ]), [`<t:${Date.parse('2026-12-24T10:00:00Z') / 1000}:t> [X](https://x.test) · eps. 1-2`,
    `<t:${Date.parse('2026-12-24T12:00:00Z') / 1000}:t> [X](https://x.test) · ep. 3`])
})

test('están todos los comandos', () => {
  assert.deepEqual([...commands.keys()], [
    'anime', 'manga', 'serie', 'pelicula', 'personaje', 'persona', 'estudio', 'calendario', 'temporada', 'season', 'perfil', 'lista',
    'vincular', 'desvincular', 'viendo', 'avisos',
  ])
})

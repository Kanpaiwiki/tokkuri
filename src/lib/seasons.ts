import { dayOf } from './days.ts'

export const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const
export type SeasonName = typeof SEASONS[number]
export interface Season { name: SeasonName, year: number }

/** Temporada de un instante en hora peninsular: enero-marzo es invierno, como en la web */
export function seasonOf(date: Date): Season {
  const [year, month] = dayOf(date).split('-').map(Number) as [number, number]
  return { name: SEASONS[Math.floor((month - 1) / 3)]!, year }
}

export function shiftSeason({ name, year }: Season, amount: number): Season {
  const index = year * 4 + SEASONS.indexOf(name) + amount
  return { name: SEASONS[index % 4]!, year: Math.floor(index / 4) }
}

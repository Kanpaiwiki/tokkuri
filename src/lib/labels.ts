import labels from '../data/labels.json' with { type: 'json' }
import type { ListStatus, MediaType } from '../api/types.ts'

type Group = keyof typeof labels

/** Etiqueta en español de un valor de diccionario; si no la hay, el propio valor */
export function label(group: Group, name: string): string {
  return (labels[group] as Record<string, string>)[name] ?? name
}

const LIST_STATUS: Record<ListStatus, [watch: string, read: string]> = {
  WATCHING: ['Viendo', 'Leyendo'],
  COMPLETED: ['Completado', 'Completado'],
  PLANNING: ['Planeado', 'Planeado'],
  PAUSED: ['En pausa', 'En pausa'],
  DROPPED: ['Abandonado', 'Abandonado'],
  REPEATING: ['Repitiendo', 'Releyendo'],
}

export const listStatusLabel = (status: ListStatus, type: MediaType) => LIST_STATUS[status][type === 'MANGA' ? 1 : 0]

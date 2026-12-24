// Lo que usa el bot de la API pública (referencia: docs.kanpaiwiki.com)

export type MediaType = 'ANIME' | 'MANGA' | 'SERIE' | 'MOVIE'
export type ListStatus = 'WATCHING' | 'COMPLETED' | 'PLANNING' | 'DROPPED' | 'PAUSED' | 'REPEATING'

export interface PartialDate { year: number | null, month: number | null, day: number | null }
export interface ImageSet { medium?: string | null, large?: string | null }

export interface Media {
  id: number
  type: MediaType
  format: string | null
  status: string | null
  title: { romaji: string, english: string | null, native: string | null, spanish: string | null }
  season: { name: string, year: number | null } | null
  start_date: PartialDate | null
  episodes: number | null
  episode_duration: number | null
  chapters: number | null
  volumes: number | null
  source: string | null
  genres: string[]
  cover: ImageSet | null
  banner: string | null
  color: string | null
  stats: { score: number | null, scored_count: number, members_count: number, favorites_count: number }
  url: string
  studios?: Company[]
}

interface Name { full: string, native: string | null }

export interface Character {
  id: number
  name: Name
  birth_date: PartialDate | null
  image: ImageSet | null
  favorites_count: number
  url: string
  media?: { role: string | null, media: Media }[]
}

export interface Person {
  id: number
  name: Name
  birth_date: PartialDate | null
  death_date: PartialDate | null
  image: ImageSet | null
  favorites_count: number
  url: string
  characters?: { role: string | null, character: Character, media: Media }[]
  staff?: { roles: string[], media: Media }[]
}

export interface Company {
  id: number
  name: { romaji: string, english: string | null, native: string | null }
  type: string | null
  founded: PartialDate | null
  closed: PartialDate | null
  image: ImageSet | null
  favorites_count: number
  url: string
  media?: { role: string, media: Media }[]
}

export interface Airing { id: number, episode: number, airing_at: string, has_aired: boolean, media: Media }

export interface User { id: number, username: string, avatar: ImageSet | null, banner: string | null, url: string, created_at: string }

export interface ListEntry { media: Media, status: ListStatus | null, score: number | null, progress: number | null }

export interface Page<T> { data: T[], meta: { next_cursor: string | null, has_more: boolean } }

export interface Notification {
  id: string
  kind: string
  message: string
  url: string | null
  image: string | null
  details: {
    title: string | null
    episode: number | null
    premiere: (PartialDate & { season: string | null }) | null
  }
  read: boolean
  created_at: string
}

/** `expires`: instante en ms */
export interface TokenSet { access: string, refresh: string, expires: number }

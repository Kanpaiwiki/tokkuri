import type { Airing, Character, Company, ListEntry, ListStatus, Media, MediaType, Page, Person, User } from './types.ts'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface Options {
  baseUrl: string
  clientId?: string
  clientSecret?: string
  fetch?: typeof fetch
}

type Params = Record<string, string | number | undefined>

const TIMEOUT_MS = 10_000
const CACHE_MS = 60_000
const CACHE_MAX = 500

export class KanpaiApi {
  #options: Options
  #fetch: typeof fetch
  #cache = new Map<string, { expires: number, value: Promise<unknown> }>()
  #token: { value: string, expires: number } | null = null
  #tokenRequest: Promise<string> | null = null

  constructor(options: Options) {
    this.#options = options
    this.#fetch = options.fetch ?? fetch
  }

  searchMedia = (type: MediaType, search: string, limit: number) =>
    this.#get<Page<Media>>('media', { type, search, limit })

  media = (id: number) => this.#get<{ data: Media }>(`media/${id}`, { include: 'studios' }).then(r => r.data)

  searchCharacters = (search: string, limit: number) => this.#get<Page<Character>>('characters', { search, limit })
  character = (id: number) => this.#get<{ data: Character }>(`characters/${id}`, { include: 'media' }).then(r => r.data)

  searchPeople = (search: string, limit: number) => this.#get<Page<Person>>('people', { search, limit })
  person = (id: number) => this.#get<{ data: Person }>(`people/${id}`, { include: 'characters,staff' }).then(r => r.data)

  searchCompanies = (search: string, limit: number) => this.#get<Page<Company>>('companies', { search, limit })
  company = (id: number) => this.#get<{ data: Company }>(`companies/${id}`, { include: 'media' }).then(r => r.data)

  schedule = (from: Date, to: Date) =>
    this.#get<Page<Airing>>('schedule', { from: from.toISOString(), to: to.toISOString(), limit: 100 })

  user = (username: string) => this.#get<{ data: User }>(`users/${encodeURIComponent(username)}`).then(r => r.data)

  userList = (username: string, type: MediaType, status: ListStatus | undefined, limit: number) =>
    this.#get<Page<ListEntry>>(`users/${encodeURIComponent(username)}/list`, { type, status, limit })

  /** GET con caché corta: el autocompletado repite muchas veces la misma búsqueda */
  #get<T>(path: string, params: Params = {}): Promise<T> {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) query.set(key, String(value))
    }
    const key = query.size ? `${path}?${query}` : path

    const cached = this.#cache.get(key)
    if (cached && cached.expires > Date.now()) return cached.value as Promise<T>

    const value = this.#request<T>(key)
    this.#cache.delete(key)
    this.#cache.set(key, { expires: Date.now() + CACHE_MS, value })
    // Los errores no se guardan
    value.catch(() => {
      if (this.#cache.get(key)?.value === value) this.#cache.delete(key)
    })
    if (this.#cache.size > CACHE_MAX) this.#cache.delete(this.#cache.keys().next().value!)

    return value
  }

  async #request<T>(path: string, retry = true): Promise<T> {
    const headers: Record<string, string> = { 'Accept': 'application/json', 'User-Agent': 'Tokkuri' }
    const authenticated = Boolean(this.#options.clientId && this.#options.clientSecret)
    if (authenticated) headers.Authorization = `Bearer ${await this.#accessToken()}`

    const response = await this.#fetch(`${this.#options.baseUrl}/api/public/v1/${path}`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    // Token revocado o claves cambiadas: se pide otro, una sola vez
    if (response.status === 401 && authenticated && retry) {
      this.#token = null
      return this.#request<T>(path, false)
    }

    const body = await response.json().catch(() => null) as { error?: { code?: string, message?: string } } | null
    if (!response.ok || !body) {
      throw new ApiError(response.status, body?.error?.code ?? 'unknown', body?.error?.message ?? `HTTP ${response.status}`)
    }

    return body as T
  }

  async #accessToken(): Promise<string> {
    if (this.#token && this.#token.expires > Date.now()) return this.#token.value
    this.#tokenRequest ??= this.#requestToken().finally(() => { this.#tokenRequest = null })

    return this.#tokenRequest
  }

  async #requestToken(): Promise<string> {
    const response = await this.#fetch(`${this.#options.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.#options.clientId!,
        client_secret: this.#options.clientSecret!,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body = await response.json().catch(() => null) as { access_token?: string, expires_in?: number } | null
    if (!response.ok || !body?.access_token) {
      throw new ApiError(response.status, 'token_error', 'La API no ha dado un token: revisa KW_CLIENT_ID y KW_CLIENT_SECRET')
    }
    this.#token = { value: body.access_token, expires: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000 }

    return this.#token.value
  }
}

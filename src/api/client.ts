import type {
  Airing, Character, Company, ListEntry, ListStatus, Media, MediaType, Notification, Page, Person, TokenSet, User,
} from './types.ts'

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

  season = (season: string, year: number) =>
    this.#get<Page<Media>>('media', { type: 'ANIME', season, year, sort: 'popularity', limit: 100 })

  schedule = (from: Date, to: Date) =>
    this.#get<Page<Airing>>('schedule', { from: from.toISOString(), to: to.toISOString(), limit: 100 })

  user = (username: string) => this.#get<{ data: User }>(`users/${encodeURIComponent(username)}`).then(r => r.data)

  userList = (username: string, type: MediaType, status: ListStatus | undefined, limit: number) =>
    this.#get<Page<ListEntry>>(`users/${encodeURIComponent(username)}/list`, { type, status, limit })

  // ─── En nombre de un usuario: con su token y sin caché ───

  me = (token: string) => this.#send<{ data: User }>('me', { token }).then(r => r.data)

  myList = (token: string, type: MediaType, status: ListStatus) =>
    this.#send<Page<ListEntry>>(`me/list?${new URLSearchParams({ type, status, limit: '100' })}`, { token })

  setProgress = (token: string, mediaId: number, progress: number) =>
    this.#send<{ data: ListEntry }>(`me/list/${mediaId}`, { token, method: 'PATCH', body: { progress } }).then(r => r.data)

  myNotifications = (token: string) =>
    this.#send<Page<Notification>>('me/notifications?limit=50', { token }).then(r => r.data)

  exchangeCode = (code: string, verifier: string, redirectUri: string) =>
    this.#oauthToken({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri })

  refreshToken = (refreshToken: string) => this.#oauthToken({ grant_type: 'refresh_token', refresh_token: refreshToken })

  async revokeToken(refreshToken: string): Promise<void> {
    const response = await this.#oauth('revoke', { token: refreshToken, token_type_hint: 'refresh_token' })
    if (!response.ok) throw new ApiError(response.status, 'revoke_error', 'No se ha podido revocar el token')
  }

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
    const authenticated = Boolean(this.#options.clientId && this.#options.clientSecret)
    try {
      return await this.#send<T>(path, { token: authenticated ? await this.#accessToken() : undefined })
    } catch (error) {
      // Token revocado o claves cambiadas: se pide otro, una sola vez
      if (!(error instanceof ApiError && error.status === 401 && error.code !== 'token_error' && authenticated && retry)) throw error
      this.#token = null
      return this.#request<T>(path, false)
    }
  }

  async #send<T>(path: string, { token, method = 'GET', body }: { token?: string, method?: string, body?: object }): Promise<T> {
    const response = await this.#fetch(`${this.#options.baseUrl}/api/public/v1/${path}`, {
      method,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Tokkuri',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    const data = await response.json().catch(() => null) as { error?: { code?: string, message?: string } } | null
    if (!response.ok || !data) {
      throw new ApiError(response.status, data?.error?.code ?? 'unknown', data?.error?.message ?? `HTTP ${response.status}`)
    }

    return data as T
  }

  async #accessToken(): Promise<string> {
    if (this.#token && this.#token.expires > Date.now()) return this.#token.value
    this.#tokenRequest ??= this.#requestToken().finally(() => { this.#tokenRequest = null })

    return this.#tokenRequest
  }

  async #requestToken(): Promise<string> {
    try {
      const { access, expires } = await this.#oauthToken({ grant_type: 'client_credentials' })
      this.#token = { value: access, expires }
      return access
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      throw new ApiError(error.status, 'token_error', `La API no ha dado un token (${error.code}): revisa KW_CLIENT_ID y KW_CLIENT_SECRET`)
    }
  }

  /** El código del error es el de OAuth2 (`invalid_grant`, `invalid_client`…) */
  async #oauthToken(params: Record<string, string>): Promise<TokenSet> {
    const response = await this.#oauth('token', params)
    const body = await response.json().catch(() => null) as
      { access_token?: string, refresh_token?: string, expires_in?: number, error?: string } | null
    if (!response.ok || !body?.access_token) {
      throw new ApiError(response.status, body?.error ?? 'unknown', `OAuth: ${body?.error ?? `HTTP ${response.status}`}`)
    }

    return {
      access: body.access_token,
      refresh: body.refresh_token ?? '',
      // Un minuto de margen
      expires: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000,
    }
  }

  #oauth(path: string, params: Record<string, string>): Promise<Response> {
    return this.#fetch(`${this.#options.baseUrl}/oauth/${path}`, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'User-Agent': 'Tokkuri' },
      body: new URLSearchParams({ ...params, client_id: this.#options.clientId ?? '', client_secret: this.#options.clientSecret ?? '' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  }
}

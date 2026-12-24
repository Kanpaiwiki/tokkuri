import { createHash, randomBytes } from 'node:crypto'
import { ApiError, type KanpaiApi } from '../api/client.ts'
import type { TokenSet } from '../api/types.ts'
import { UserError } from '../commands/types.ts'
import type { Link, Store } from './store.ts'

const SCOPES = ['profile:read', 'lists:read', 'lists:write', 'notifications:read']
// Lo que dura el código de la API
const PENDING_MS = 10 * 60_000

const RELINK = 'La conexión con tu cuenta de KanpaiWiki ha caducado o la has quitado en la web. Vuelve a usar `/vincular`.'
const EXPIRED_CODE = 'Ese código no vale o ha caducado. Usa `/vincular` otra vez y copia el código nuevo entero.'

interface Options { clientId: string, siteUrl: string, redirectUri: string }

/**
 * Cuentas de KanpaiWiki vinculadas a usuarios de Discord (OAuth2 con PKCE).
 *
 * El bot no recibe la vuelta de OAuth: la web enseña el código y el usuario
 * lo pega en Discord. Además de no abrir ningún puerto, así un enlace de
 * /vincular enviado a otra persona no sirve para quedarse con su cuenta: el
 * código sale en su navegador, no en el de quien lo mandó.
 */
export class Accounts {
  /** Al vincular o desvincular (roles) */
  onChange: (discordId: string, linked: boolean) => void = () => {}
  #api: KanpaiApi
  #store: Store
  #options: Options
  #pending = new Map<string, { verifier: string, expires: number }>()
  #refreshing = new Map<string, Promise<TokenSet>>()

  constructor(api: KanpaiApi, store: Store, options: Options) {
    this.#api = api
    this.#store = store
    this.#options = options
  }

  find = (discordId: string): Link | null => this.#store.find(discordId)

  require(discordId: string): Link {
    const link = this.find(discordId)
    if (!link) throw new UserError('Primero vincula tu cuenta de KanpaiWiki con `/vincular`.')
    return link
  }

  /** URL de la web donde se da permiso */
  start(discordId: string): string {
    for (const [id, { expires }] of this.#pending) if (expires < Date.now()) this.#pending.delete(id)

    const verifier = randomBytes(32).toString('base64url')
    this.#pending.set(discordId, { verifier, expires: Date.now() + PENDING_MS })

    return `${this.#options.siteUrl}/oauth/authorize?${new URLSearchParams({
      response_type: 'code',
      client_id: this.#options.clientId,
      redirect_uri: this.#options.redirectUri,
      scope: SCOPES.join(' '),
      // La API lo exige; aquí ata el código a la cuenta PKCE, no el state
      state: 'discord',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    })}`
  }

  async finish(discordId: string, input: string): Promise<Link> {
    const pending = this.#pending.get(discordId)
    const code = input.replace(/\s+/g, '')
    if (!pending || pending.expires < Date.now() || !code) throw new UserError(EXPIRED_CODE)

    let tokens: TokenSet
    try {
      tokens = await this.#api.exchangeCode(code, pending.verifier, this.#options.redirectUri)
    } catch (error) {
      if (error instanceof ApiError && ['invalid_grant', 'invalid_request'].includes(error.code)) throw new UserError(EXPIRED_CODE)
      throw error
    }
    this.#pending.delete(discordId)

    const user = await this.#api.me(tokens.access)
    this.#store.save(discordId, user, tokens)
    this.onChange(discordId, true)

    return this.require(discordId)
  }

  /** Borra la cuenta del bot y revoca el acceso en KanpaiWiki */
  async unlink(discordId: string): Promise<void> {
    this.require(discordId)
    const tokens = this.#store.tokens(discordId)
    this.#forget(discordId)
    if (tokens) await this.#api.revokeToken(tokens.refresh)
  }

  /** Llama a la API como ese usuario, renovando el token si hace falta */
  async as<T>(discordId: string, request: (token: string) => Promise<T>): Promise<T> {
    this.require(discordId)
    const tokens = this.#store.tokens(discordId)
    if (!tokens) throw new UserError(RELINK)

    const current = tokens.expires > Date.now() ? tokens : await this.#refresh(discordId, tokens)
    try {
      return await request(current.access)
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
      // Revocado antes de caducar: si tampoco se puede renovar, se olvida la cuenta
      return request((await this.#refresh(discordId, current)).access)
    }
  }

  /** El refresh token es de un solo uso: dos comandos a la vez comparten la renovación */
  #refresh(discordId: string, tokens: TokenSet): Promise<TokenSet> {
    let running = this.#refreshing.get(discordId)
    if (!running) {
      running = this.#requestRefresh(discordId, tokens).finally(() => this.#refreshing.delete(discordId))
      this.#refreshing.set(discordId, running)
    }
    return running
  }

  async #requestRefresh(discordId: string, tokens: TokenSet): Promise<TokenSet> {
    // Otra petición puede haberlo renovado mientras esta esperaba su respuesta
    const stored = this.#store.tokens(discordId)
    if (stored && stored.access !== tokens.access) return stored

    try {
      const renewed = await this.#api.refreshToken(tokens.refresh)
      this.#store.saveTokens(discordId, renewed)
      return renewed
    } catch (error) {
      // Solo si la API rechaza el token: un `invalid_client` sería un fallo de
      // configuración del bot y no debe borrar las cuentas de nadie
      if (!(error instanceof ApiError && error.code === 'invalid_grant')) throw error
      this.#forget(discordId)
      throw new UserError(RELINK)
    }
  }

  #forget(discordId: string): void {
    this.#store.remove(discordId)
    this.onChange(discordId, false)
  }
}

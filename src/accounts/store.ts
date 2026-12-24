import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { TokenSet } from '../api/types.ts'

/** Última página de avisos vista: sus ids y la fecha (ISO) del más antiguo */
export interface Seen { ids: string[], after: string }

export interface Link { discordId: string, userId: number, username: string, dm: boolean }

type Row = { discord_id: string, user_id: number, username: string, dm: number }

const toLink = (row: Row): Link => ({ discordId: row.discord_id, userId: row.user_id, username: row.username, dm: row.dm === 1 })

/**
 * Cuentas vinculadas. Los tokens van cifrados (AES-256-GCM) con una clave
 * derivada del secret de la app: una copia del fichero sola no sirve de nada.
 * Si se regenera el secret, hay que volver a vincular las cuentas.
 */
export class Store {
  #db: DatabaseSync
  #key: Buffer

  constructor(path: string, secret: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.#db = new DatabaseSync(path)
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS links (
        discord_id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        username TEXT NOT NULL,
        tokens BLOB NOT NULL,
        dm INTEGER NOT NULL DEFAULT 0,
        dm_state TEXT
      ) STRICT
    `)
    this.#key = Buffer.from(hkdfSync('sha256', secret, 'tokkuri', 'tokens', 32))
  }

  find(discordId: string): Link | null {
    const row = this.#db.prepare('SELECT * FROM links WHERE discord_id = ?').get(discordId)
    return row ? toLink(row as unknown as Row) : null
  }

  all = (): Link[] => (this.#db.prepare('SELECT * FROM links').all() as unknown as Row[]).map(toLink)

  save(discordId: string, user: { id: number, username: string }, tokens: TokenSet): void {
    this.#db.prepare(`
      INSERT INTO links (discord_id, user_id, username, tokens) VALUES (?, ?, ?, ?)
      ON CONFLICT (discord_id) DO UPDATE SET
        user_id = excluded.user_id, username = excluded.username, tokens = excluded.tokens, dm = 0, dm_state = NULL
    `).run(discordId, user.id, user.username, this.#encrypt(tokens))
  }

  /** null si no hay cuenta o si se cifraron con otro secret */
  tokens(discordId: string): TokenSet | null {
    const row = this.#db.prepare('SELECT tokens FROM links WHERE discord_id = ?').get(discordId) as { tokens: Uint8Array } | undefined
    return row ? this.#decrypt(row.tokens) : null
  }

  saveTokens(discordId: string, tokens: TokenSet): void {
    this.#db.prepare('UPDATE links SET tokens = ? WHERE discord_id = ?').run(this.#encrypt(tokens), discordId)
  }

  /** null = avisos apagados */
  setSeen(discordId: string, seen: Seen | null): void {
    this.#db.prepare('UPDATE links SET dm = ?, dm_state = ? WHERE discord_id = ?')
      .run(seen ? 1 : 0, seen ? JSON.stringify(seen) : null, discordId)
  }

  seen(discordId: string): Seen {
    const row = this.#db.prepare('SELECT dm_state FROM links WHERE discord_id = ?').get(discordId) as { dm_state: string | null } | undefined
    return row?.dm_state ? JSON.parse(row.dm_state) as Seen : { ids: [], after: '' }
  }

  remove(discordId: string): void {
    this.#db.prepare('DELETE FROM links WHERE discord_id = ?').run(discordId)
  }

  close = () => this.#db.close()

  #encrypt(tokens: TokenSet): Buffer {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.#key, iv)
    const data = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), data])
  }

  #decrypt(blob: Uint8Array): TokenSet | null {
    const data = Buffer.from(blob)
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.#key, data.subarray(0, 12))
      decipher.setAuthTag(data.subarray(12, 28))
      return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')) as TokenSet
    } catch {
      return null
    }
  }
}

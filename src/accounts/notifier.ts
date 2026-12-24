import { DiscordAPIError, EmbedBuilder, RESTJSONErrorCodes, type Client } from 'discord.js'
import type { KanpaiApi } from '../api/client.ts'
import type { Notification } from '../api/types.ts'
import { UserError } from '../commands/types.ts'
import { color, joinLines, link, partialDate, truncate } from '../lib/format.ts'
import { label } from '../lib/labels.ts'
import type { Accounts } from './accounts.ts'
import type { Seen, Store } from './store.ts'

const INTERVAL_MS = 5 * 60_000

function premiereDate(premiere: Notification['details']['premiere']): string {
  if (!premiere) return 'Ya tiene fecha de estreno'
  const date = premiere.season && !premiere.month
    ? `${label('season', premiere.season.toUpperCase())} de ${premiere.year}`.toLowerCase()
    : partialDate(premiere)
  return date ? `Se estrenará: ${date}` : 'Ya tiene fecha de estreno'
}

/** Solo lo que tiene que ver con obras de su lista; lo social se queda en la web */
const TEXTS: Record<string, (details: Notification['details']) => string> = {
  new_episode: ({ episode }) => `Ya se ha emitido el episodio ${episode}`,
  media_premiered: () => '¡Ya se ha estrenado!',
  premiere_announced: ({ premiere }) => premiereDate(premiere),
  new_trailer: () => 'Tiene tráiler nuevo',
  related_media_added: () => 'Se ha añadido a KanpaiWiki',
}

/**
 * Avisos aún no enviados, del más antiguo al más nuevo. La fecha hace falta
 * porque al borrar avisos en la web entran en la página otros más antiguos.
 */
export function pendingNotifications(notifications: Notification[], seen: Seen): Notification[] {
  return notifications
    .filter(n => !seen.ids.includes(n.id) && n.created_at >= seen.after && !n.read && n.kind in TEXTS)
    .reverse()
}

export function nextSeen(notifications: Notification[], previous?: Seen): Seen {
  const oldest = notifications.at(-1)?.created_at ?? ''
  const after = previous && previous.after > oldest ? previous.after : oldest
  return { ids: notifications.map(n => n.id), after }
}

export function notificationEmbed(notifications: Notification[]): EmbedBuilder {
  const lines = notifications.map(({ kind, details, url }) => {
    const title = truncate(details.title ?? 'KanpaiWiki', 80)
    return `**${url ? link(title, url) : title}** · ${TEXTS[kind]!(details)}`
  })
  return new EmbedBuilder()
    .setTitle('Novedades de lo que sigues')
    .setColor(color(null))
    .setDescription(joinLines(lines))
    .setThumbnail(notifications.length === 1 ? notifications[0]!.image : null)
    .setFooter({ text: 'Para apagarlos: /avisos · KanpaiWiki' })
}

const cannotReceive = (error: unknown) =>
  error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.CannotSendMessagesToThisUser

/** Avisos por privado: las notificaciones de la web sobre obras, para quien los activa */
export class Notifier {
  #client: Client
  #api: KanpaiApi
  #accounts: Accounts
  #store: Store
  #running = false

  constructor(client: Client, api: KanpaiApi, accounts: Accounts, store: Store) {
    this.#client = client
    this.#api = api
    this.#accounts = accounts
    this.#store = store
  }

  start(): void {
    setInterval(() => { void this.check() }, INTERVAL_MS).unref()
    void this.check()
  }

  async enable(discordId: string): Promise<void> {
    const notifications = await this.#accounts.as(discordId, token => this.#api.myNotifications(token))
    try {
      await this.#client.users.send(discordId, 'Avisos activados: te escribiré por aquí cuando haya novedades de lo que sigues en KanpaiWiki.')
    } catch (error) {
      if (!cannotReceive(error)) throw error
      throw new UserError('No puedo escribirte por privado. Permite los mensajes directos de este servidor en sus ajustes de privacidad y vuelve a probar.')
    }
    // Lo anterior a activarlos no se envía
    this.#store.setSeen(discordId, nextSeen(notifications))
  }

  disable(discordId: string): void {
    this.#accounts.require(discordId)
    this.#store.setSeen(discordId, null)
  }

  /** De uno en uno: ni la API ni Discord reciben ráfagas */
  async check(): Promise<void> {
    if (this.#running) return
    this.#running = true
    try {
      for (const link of this.#store.all()) {
        if (link.dm) await this.#checkUser(link.discordId).catch(error => {
          if (!(error instanceof UserError)) console.error('[avisos]', error)
        })
      }
    } finally {
      this.#running = false
    }
  }

  async #checkUser(discordId: string): Promise<void> {
    const notifications = await this.#accounts.as(discordId, token => this.#api.myNotifications(token))
    // Los puede haber apagado mientras respondía la API
    if (!this.#store.find(discordId)?.dm) return

    const seen = this.#store.seen(discordId)
    const pending = pendingNotifications(notifications, seen)
    if (pending.length) {
      try {
        await this.#client.users.send(discordId, { embeds: [notificationEmbed(pending)] })
      } catch (error) {
        if (!cannotReceive(error)) throw error
        this.#store.setSeen(discordId, null)
        return
      }
    }
    this.#store.setSeen(discordId, nextSeen(notifications, seen))
  }
}

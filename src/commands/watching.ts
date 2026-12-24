import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, SlashCommandBuilder, type ButtonInteraction, type InteractionEditReplyOptions } from 'discord.js'
import type { Accounts } from '../accounts/accounts.ts'
import type { KanpaiApi } from '../api/client.ts'
import type { ListEntry, MediaType } from '../api/types.ts'
import { watchingEmbed } from '../lib/embeds.ts'
import { truncate } from '../lib/format.ts'
import type { Command } from './types.ts'

const PAGE_SIZE = 5

const total = ({ media }: ListEntry) => media.type === 'MANGA' ? media.chapters : media.episodes
const progressOf = (entry: ListEntry) => entry.progress ?? 0

export function watchingReply(entries: ListEntry[], type: MediaType, requestedPage: number, notice: string | null = null): InteractionEditReplyOptions {
  const lastPage = Math.max(0, Math.ceil(entries.length / PAGE_SIZE) - 1)
  const page = Math.min(requestedPage, lastPage)
  const visible = entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const rows: ActionRowBuilder<ButtonBuilder>[] = []

  if (visible.length) {
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(visible.map(entry => new ButtonBuilder()
      .setCustomId(`viendo:plus-${type}-${page}-${entry.media.id}-${progressOf(entry)}`)
      .setLabel(`+1 ${truncate(entry.media.title.romaji, 30)}`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(progressOf(entry) >= (total(entry) ?? Infinity)))))
  }
  if (lastPage > 0) {
    const button = (target: number, text: string, disabled: boolean) => new ButtonBuilder()
      .setCustomId(`viendo:page-${type}-${target}`).setLabel(text).setStyle(ButtonStyle.Secondary).setDisabled(disabled)
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
      button(page - 1, '‹ Anteriores', page === 0),
      button(page + 1, 'Siguientes ›', page === lastPage),
    ))
  }

  return { content: notice ?? '', embeds: [watchingEmbed(visible, type, page, lastPage)], components: rows }
}

/**
 * La lista viene por último cambio: tras un +1, esa obra pasaría a ser la
 * primera y el botón pulsado sería ya el de otra. Se deja el orden que había
 * en el mensaje, y así pulsar dos veces en el mismo sitio suma a la misma.
 */
export function keepOrder(entries: ListEntry[], page: number, shownIds: number[]): ListEntry[] {
  const shown = shownIds.flatMap(id => entries.find(entry => entry.media.id === id) ?? [])
  const rest = entries.filter(entry => !shownIds.includes(entry.media.id))
  return [...rest.slice(0, page * PAGE_SIZE), ...shown, ...rest.slice(page * PAGE_SIZE)]
}

const shownIds = (interaction: ButtonInteraction): number[] => {
  const ids: number[] = []
  for (const row of interaction.message.components) {
    if (row.type !== ComponentType.ActionRow) continue
    for (const component of row.components) {
      const customId = 'customId' in component ? component.customId : null
      const id = /^viendo:plus-[A-Z]+-\d+-(\d+)-/.exec(customId ?? '')?.[1]
      if (id) ids.push(Number(id))
    }
  }
  return ids
}

async function addOne(interaction: ButtonInteraction, api: KanpaiApi, accounts: Accounts, type: MediaType, page: number, mediaId: number, shown: number) {
  const userId = interaction.user.id
  const { data } = await accounts.as(userId, token => api.myList(token, type, 'WATCHING'))
  const entries = keepOrder(data, page, shownIds(interaction))
  const entry = entries.find(e => e.media.id === mediaId)

  if (!entry) return watchingReply(entries, type, page, 'Esa obra ya no está entre lo que tienes en curso.')

  const title = truncate(entry.media.title.romaji, 80)
  // Mensaje antiguo o doble pulsación: lo de la web manda
  if (progressOf(entry) !== shown) {
    return watchingReply(entries, type, page, `Tu lista había cambiado: vas por el ${progressOf(entry)} de «${title}». No he sumado nada.`)
  }

  const updated = await accounts.as(userId, token => api.setProgress(token, mediaId, shown + 1))
  const unit = type === 'MANGA' ? 'Capítulo' : 'Episodio'
  const completed = updated.status === 'COMPLETED'
  const remaining = updated.status === 'WATCHING'
    ? entries.map(e => e === entry ? updated : e)
    : entries.filter(e => e !== entry)

  return watchingReply(remaining, type, page, `${unit} ${shown + 1} de «${title}» apuntado.${completed ? ' ¡Completado!' : ''}`)
}

export const watchingCommand: Command = {
  personal: true,
  data: new SlashCommandBuilder()
    .setName('viendo')
    .setDescription('Lo que estás viendo o leyendo, con botones para sumar episodios')
    .addStringOption(o => o.setName('tipo').setDescription('Anime si no eliges nada').addChoices(
      { name: 'Anime', value: 'ANIME' },
      { name: 'Manga', value: 'MANGA' },
      { name: 'Series', value: 'SERIE' },
    ))
    .toJSON(),
  async run(interaction, api, { accounts }) {
    const type = (interaction.options.getString('tipo') ?? 'ANIME') as MediaType
    const { data } = await accounts.as(interaction.user.id, token => api.myList(token, type, 'WATCHING'))
    return watchingReply(data, type, 0)
  },
  async button(interaction, data, api, { accounts }) {
    const [action, type, page, mediaId, shown] = data.split('-')
    if (action === 'plus') return addOne(interaction, api, accounts, type as MediaType, Number(page), Number(mediaId), Number(shown))

    const list = await accounts.as(interaction.user.id, token => api.myList(token, type as MediaType, 'WATCHING'))
    return watchingReply(list.data, type as MediaType, Number(page))
  },
}

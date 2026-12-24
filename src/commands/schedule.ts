import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, type InteractionEditReplyOptions } from 'discord.js'
import type { KanpaiApi } from '../api/client.ts'
import type { Airing } from '../api/types.ts'
import { config } from '../config.ts'
import { addDays, dayName, dayOf, startOfDay } from '../lib/days.ts'
import { color, joinLines, link, truncate } from '../lib/format.ts'
import type { Command } from './types.ts'

const LAST_DAY = 6

/** Varios episodios de la misma obra a la misma hora, en una línea */
export function scheduleLines(airings: Airing[]): string[] {
  const groups = new Map<string, Airing[]>()
  for (const airing of airings) {
    const key = `${airing.media.id}@${airing.airing_at}`
    groups.set(key, [...groups.get(key) ?? [], airing])
  }

  return [...groups.values()].map((group) => {
    const { media, airing_at } = group[0]!
    const episodes = group.map(a => a.episode)
    const [first, last] = [Math.min(...episodes), Math.max(...episodes)]
    // Discord enseña esta marca en la hora local de cada uno
    return `<t:${Math.floor(Date.parse(airing_at) / 1000)}:t> ${link(truncate(media.title.romaji, 80), media.url)} · ${first === last ? `ep. ${first}` : `eps. ${first}-${last}`}`
  })
}

async function scheduleReply(api: KanpaiApi, requestedDay: string): Promise<InteractionEditReplyOptions> {
  const today = dayOf(new Date())
  // Un mensaje antiguo puede pedir un día que ya ha pasado
  const lastDay = addDays(today, LAST_DAY)
  const day = requestedDay < today ? today : requestedDay > lastDay ? lastDay : requestedDay

  // `to` entra en el rango de la API: un milisegundo menos para no traer el día siguiente
  const { data } = await api.schedule(startOfDay(day), new Date(startOfDay(addDays(day, 1)).getTime() - 1))
  const lines = scheduleLines(data)
  const name = dayName(day)

  const embed = new EmbedBuilder()
    .setTitle(`Programación: ${day === today ? `hoy, ${name}` : name}`)
    .setURL(`${config.siteUrl}/schedule`)
    .setColor(color(null))
    .setDescription(lines.length ? joinLines(lines) : 'No hay episodios programados para este día.')
    .setFooter({ text: 'Horas en tu zona horaria · KanpaiWiki' })

  const button = (target: string, text: string, disabled: boolean) => new ButtonBuilder()
    .setCustomId(`calendario:${target}`).setLabel(text).setStyle(ButtonStyle.Secondary).setDisabled(disabled)

  return {
    embeds: [embed],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
      button(addDays(day, -1), '‹ Día anterior', day === today),
      button(addDays(day, 1), 'Día siguiente ›', day === lastDay),
    )],
  }
}

export const scheduleCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('calendario')
    .setDescription('Episodios que se emiten cada día, durante los próximos siete')
    .addIntegerOption(o => o.setName('dia').setDescription('Hoy si no eliges nada').addChoices(
      { name: 'Hoy', value: 0 },
      { name: 'Mañana', value: 1 },
      { name: 'Pasado mañana', value: 2 },
    ))
    .toJSON(),
  run: (interaction, api) => scheduleReply(api, addDays(dayOf(new Date()), interaction.options.getInteger('dia') ?? 0)),
  button: (_interaction, day, api) => scheduleReply(api, day),
}

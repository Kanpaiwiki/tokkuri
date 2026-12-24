import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, type InteractionEditReplyOptions } from 'discord.js'
import type { KanpaiApi } from '../api/client.ts'
import type { Media } from '../api/types.ts'
import { config } from '../config.ts'
import { color, joinLines, link, truncate } from '../lib/format.ts'
import { label } from '../lib/labels.ts'
import { SEASONS, seasonOf, shiftSeason, type Season, type SeasonName } from '../lib/seasons.ts'
import type { Command } from './types.ts'

const PAGE_SIZE = 15
// Las que admite la API pública
const [MIN_YEAR, MAX_YEAR] = [1900, 2100]

const seasonLabel = ({ name, year }: Season) => `${label('season', name)} ${year}`

function seasonLine(media: Media): string {
  const parts = [link(truncate(media.title.romaji, 80), media.url)]
  if (media.format) parts.push(label('format', media.format))
  if (media.episodes) parts.push(`${media.episodes} ep.`)
  if (media.stats.scored_count > 0 && media.stats.score) parts.push(`★ ${Math.round(media.stats.score)}`)
  return parts.join(' · ')
}

async function seasonReply(api: KanpaiApi, command: string, season: Season, requestedPage: number): Promise<InteractionEditReplyOptions> {
  const { data, meta } = await api.season(season.name, season.year)
  const lastPage = Math.max(0, Math.ceil(data.length / PAGE_SIZE) - 1)
  const page = Math.min(requestedPage, lastPage)
  const lines = data.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(seasonLine)
  const total = meta.has_more ? `más de ${data.length} animes` : data.length === 1 ? '1 anime' : `${data.length} animes`

  const embed = new EmbedBuilder()
    .setTitle(`Temporada: ${seasonLabel(season)}`)
    .setURL(`${config.siteUrl}/anime/season/${season.name.toLowerCase()}/${season.year}`)
    .setColor(color(null))
    .setDescription(lines.length ? joinLines(lines) : 'Aún no hay animes de esta temporada.')
    .setFooter({ text: [lines.length ? `Página ${page + 1} de ${lastPage + 1} · ${total}, por popularidad` : null, 'KanpaiWiki'].filter(Boolean).join(' · ') })

  // El prefijo distingue dos botones que llevarían al mismo sitio: Discord no admite ids repetidos
  const button = (kind: string, target: Season, targetPage: number, text: string, disabled: boolean) => new ButtonBuilder()
    .setCustomId(`${command}:${kind}-${target.name}-${target.year}-${targetPage}`)
    .setLabel(text).setStyle(ButtonStyle.Secondary).setDisabled(disabled)
  const [previous, next] = [shiftSeason(season, -1), shiftSeason(season, 1)]

  const rows = [new ActionRowBuilder<ButtonBuilder>().addComponents(
    button('s', previous, 0, `‹ ${seasonLabel(previous)}`, previous.year < MIN_YEAR),
    button('s', next, 0, `${seasonLabel(next)} ›`, next.year > MAX_YEAR),
  )]
  if (lastPage > 0) {
    rows.unshift(new ActionRowBuilder<ButtonBuilder>().addComponents(
      button('p', season, page - 1, '‹ Página anterior', page === 0),
      button('p', season, page + 1, 'Página siguiente ›', page === lastPage),
    ))
  }

  return { embeds: [embed], components: rows }
}

const seasonCommand = (name: string, seasonOption: string, yearOption: string): Command => ({
  data: new SlashCommandBuilder()
    .setName(name)
    .setDescription('Animes de la temporada actual o de la que elijas')
    .addStringOption(o => o.setName(seasonOption).setDescription('La actual si no eliges nada')
      .addChoices(SEASONS.map(value => ({ name: label('season', value), value }))))
    .addIntegerOption(o => o.setName(yearOption).setDescription('El actual si no pones nada')
      .setMinValue(MIN_YEAR).setMaxValue(MAX_YEAR))
    .toJSON(),
  run(interaction, api) {
    const current = seasonOf(new Date())
    return seasonReply(api, name, {
      name: (interaction.options.getString(seasonOption) ?? current.name) as SeasonName,
      year: interaction.options.getInteger(yearOption) ?? current.year,
    }, 0)
  },
  button(_interaction, data, api) {
    const [, season, year, page] = data.split('-')
    return seasonReply(api, name, { name: season as SeasonName, year: Number(year) }, Number(page))
  },
})

// El mismo comando con los dos nombres
export const seasonCommands = [seasonCommand('temporada', 'temporada', 'año'), seasonCommand('season', 'season', 'year')]

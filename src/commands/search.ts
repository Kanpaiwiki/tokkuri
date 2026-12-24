import { SlashCommandBuilder, type EmbedBuilder } from 'discord.js'
import type { KanpaiApi } from '../api/client.ts'
import type { Character, Company, Media, MediaType, Page, Person } from '../api/types.ts'
import { characterEmbed, companyEmbed, mediaEmbed, personEmbed } from '../lib/embeds.ts'
import { mediaYear, truncate } from '../lib/format.ts'
import { label } from '../lib/labels.ts'
import { UserError, type Command } from './types.ts'

const SUGGESTIONS = 10
const MIN_LENGTH = 2
const ID_PREFIX = 'id:'

interface Search<T extends { id: number }> {
  name: string
  description: string
  option: string
  optionDescription: string
  search: (api: KanpaiApi, text: string, limit: number) => Promise<Page<T>>
  find: (api: KanpaiApi, id: number) => Promise<T>
  suggestion: (item: T) => string
  embed: (item: T) => EmbedBuilder
}

/**
 * Al elegir una sugerencia llega `id:123`; si se envía el texto tal cual, se
 * coge el primer resultado. El prefijo evita confundir un id con un título
 * que sea un número («86»).
 */
export function parseId(value: string): number | null {
  const match = /^id:(\d+)$/.exec(value)
  return match ? Number(match[1]) : null
}

function searchCommand<T extends { id: number }>(options: Search<T>): Command {
  return {
    data: new SlashCommandBuilder()
      .setName(options.name)
      .setDescription(options.description)
      .addStringOption(o => o.setName(options.option).setDescription(options.optionDescription)
        .setRequired(true).setAutocomplete(true).setMaxLength(100))
      .toJSON(),

    async run(interaction, api) {
      const value = interaction.options.getString(options.option, true).trim()
      let id = parseId(value)
      if (id === null) {
        id = (value ? (await options.search(api, value, 1)).data[0]?.id : null) ?? null
        if (id === null) throw new UserError(`No he encontrado nada con «${truncate(value, 80)}».`)
      }
      return { embeds: [options.embed(await options.find(api, id))] }
    },

    async autocomplete(interaction, api) {
      const text = interaction.options.getFocused().trim()
      if (text.length < MIN_LENGTH || parseId(text) !== null) return []
      const { data } = await options.search(api, text, SUGGESTIONS)
      return data.map(item => ({ name: truncate(options.suggestion(item), 100), value: `${ID_PREFIX}${item.id}` }))
    },
  }
}

const mediaCommand = (name: string, type: MediaType, description: string) => searchCommand<Media>({
  name,
  description,
  option: 'titulo',
  optionDescription: 'Título en cualquier idioma',
  search: (api, text, limit) => api.searchMedia(type, text, limit),
  find: (api, id) => api.media(id),
  suggestion: (media) => {
    const details = [media.format && label('format', media.format), mediaYear(media)].filter(Boolean).join(', ')
    return truncate(media.title.romaji, details ? 97 - details.length : 100) + (details ? ` (${details})` : '')
  },
  embed: mediaEmbed,
})

const withNative = (name: string, native: string | null) => native && native !== name ? `${name} · ${native}` : name

export const searchCommands: Command[] = [
  mediaCommand('anime', 'ANIME', 'Busca un anime en KanpaiWiki'),
  mediaCommand('manga', 'MANGA', 'Busca un manga, manhwa o novela en KanpaiWiki'),
  mediaCommand('serie', 'SERIE', 'Busca una serie en KanpaiWiki'),
  mediaCommand('pelicula', 'MOVIE', 'Busca una película en KanpaiWiki'),
  searchCommand<Character>({
    name: 'personaje',
    description: 'Busca un personaje en KanpaiWiki',
    option: 'nombre',
    optionDescription: 'Nombre del personaje',
    search: (api, text, limit) => api.searchCharacters(text, limit),
    find: (api, id) => api.character(id),
    suggestion: c => withNative(c.name.full, c.name.native),
    embed: characterEmbed,
  }),
  searchCommand<Person>({
    name: 'persona',
    description: 'Busca seiyuus, actores o staff en KanpaiWiki',
    option: 'nombre',
    optionDescription: 'Nombre de la persona',
    search: (api, text, limit) => api.searchPeople(text, limit),
    find: (api, id) => api.person(id),
    suggestion: p => withNative(p.name.full, p.name.native),
    embed: personEmbed,
  }),
  searchCommand<Company>({
    name: 'estudio',
    description: 'Busca un estudio, editorial u otra compañía en KanpaiWiki',
    option: 'nombre',
    optionDescription: 'Nombre de la compañía',
    search: (api, text, limit) => api.searchCompanies(text, limit),
    find: (api, id) => api.company(id),
    suggestion: c => withNative(c.name.romaji, c.name.native),
    embed: companyEmbed,
  }),
]

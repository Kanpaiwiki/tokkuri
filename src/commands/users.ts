import { SlashCommandBuilder } from 'discord.js'
import { ApiError } from '../api/client.ts'
import type { ListStatus, MediaType } from '../api/types.ts'
import { listEmbed, userEmbed } from '../lib/embeds.ts'
import { listStatusLabel } from '../lib/labels.ts'
import { UserError, type Command } from './types.ts'

const LIST_LIMIT = 15
const WATCHING_LIMIT = 5

async function forUser<T>(username: string, request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw new UserError(`No existe el usuario «${username}» en KanpaiWiki.`)
    if (error instanceof ApiError && error.code === 'private_profile') throw new UserError(`El perfil de «${username}» es privado.`)
    throw error
  }
}

export const profileCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Perfil público de un usuario de KanpaiWiki')
    .addStringOption(o => o.setName('usuario').setDescription('Nombre de usuario en KanpaiWiki').setRequired(true).setMaxLength(50))
    .toJSON(),
  async run(interaction, api) {
    const username = interaction.options.getString('usuario', true).trim()
    const user = await forUser(username, api.user(username))
    const { data } = await forUser(username, api.userList(user.username, 'ANIME', 'WATCHING', WATCHING_LIMIT))
    return { embeds: [userEmbed(user, data)] }
  },
}

export const listCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('lista')
    .setDescription('Lista pública de un usuario de KanpaiWiki')
    .addStringOption(o => o.setName('usuario').setDescription('Nombre de usuario en KanpaiWiki').setRequired(true).setMaxLength(50))
    .addStringOption(o => o.setName('tipo').setDescription('Anime si no eliges nada').addChoices(
      { name: 'Anime', value: 'ANIME' },
      { name: 'Manga', value: 'MANGA' },
      { name: 'Series', value: 'SERIE' },
      { name: 'Películas', value: 'MOVIE' },
    ))
    .addStringOption(o => o.setName('estado').setDescription('Todos si no eliges nada').addChoices(
      { name: 'Viendo / Leyendo', value: 'WATCHING' },
      { name: 'Completado', value: 'COMPLETED' },
      { name: 'Planeado', value: 'PLANNING' },
      { name: 'En pausa', value: 'PAUSED' },
      { name: 'Abandonado', value: 'DROPPED' },
      { name: 'Repitiendo', value: 'REPEATING' },
    ))
    .toJSON(),
  async run(interaction, api) {
    const username = interaction.options.getString('usuario', true).trim()
    const type = (interaction.options.getString('tipo') ?? 'ANIME') as MediaType
    const status = (interaction.options.getString('estado') ?? undefined) as ListStatus | undefined

    const user = await forUser(username, api.user(username))
    const { data, meta } = await forUser(username, api.userList(user.username, type, status, LIST_LIMIT))
    return { embeds: [listEmbed(user, type, status ? listStatusLabel(status, type) : null, data, meta.has_more)] }
  },
}

import { EmbedBuilder } from 'discord.js'
import type { Character, Company, ListEntry, Media, MediaType, Person, User } from '../api/types.ts'
import { color, joinLines, link, mediaYear, number, partialDate, truncate } from './format.ts'
import { label, listStatusLabel } from './labels.ts'

const MAX_CREDITS = 8

type Field = { name: string, value: string, inline: boolean }

const field = (name: string, value: string | number | null | undefined, inline = true): Field[] =>
  value === null || value === undefined || value === '' ? [] : [{ name, value: truncate(String(value), 1024), inline }]

const favorites = (count: number) => count > 0 ? field('Favoritos', number(count)) : []

function base(title: string, url: string, image: string | null | undefined): EmbedBuilder {
  return new EmbedBuilder().setTitle(truncate(title, 256)).setURL(url).setColor(color(null)).setThumbnail(image ?? null)
}

export function mediaEmbed(media: Media): EmbedBuilder {
  const { romaji, spanish, english, native } = media.title
  const otherTitles = [...new Set([spanish ?? english, native])].filter(t => t && t !== romaji)
  const studios = media.studios?.map(s => s.name.romaji).join(', ')

  return base(romaji, media.url, media.cover?.large ?? media.cover?.medium)
    .setColor(color(media.color))
    .setImage(media.banner)
    .setDescription(otherTitles.length ? truncate(otherTitles.join(' · '), 1000) : null)
    .addFields(
      ...field('Formato', media.format && label('format', media.format)),
      ...field('Estado', media.status && label('status', media.status)),
      ...field('Nota', media.stats.scored_count > 0 && media.stats.score ? `${Math.round(media.stats.score)} / 100` : null),
      ...field('Episodios', media.type === 'MOVIE' ? null : media.episodes),
      ...field('Duración', media.type === 'MOVIE' && media.episode_duration ? `${media.episode_duration} min` : null),
      ...field('Capítulos', media.chapters),
      ...field('Volúmenes', media.volumes),
      ...field('Temporada', media.season && [label('season', media.season.name), media.season.year].filter(Boolean).join(' ')),
      ...field(media.type === 'MANGA' ? 'Publicación' : 'Estreno', partialDate(media.start_date)),
      ...field('Fuente', media.source && label('source', media.source)),
      ...field('Estudio', studios),
      ...field('Géneros', media.genres.map(g => label('genre', g)).join(', '), false),
    )
    .setFooter({ text: `${label('type', media.type)} · KanpaiWiki` })
}

const mediaLink = (media: Media) => {
  const year = mediaYear(media)
  return link(truncate(media.title.romaji, 80), media.url) + (year ? ` (${year})` : '')
}

/** Primeras obras, sin repetir (una persona puede salir varias veces en la misma) */
function credits(items: { media: Media, detail: string }[]): string {
  const unique = [...new Map(items.map(item => [item.media.id, item])).values()]
  const lines = unique.slice(0, MAX_CREDITS).map(({ media, detail }) => `${mediaLink(media)}${detail ? ` · ${detail}` : ''}`)
  return joinLines(lines, 1000)
}

export function characterEmbed(character: Character): EmbedBuilder {
  return base(character.name.full, character.url, character.image?.medium)
    .setDescription(character.name.native)
    .addFields(
      ...field('Cumpleaños', partialDate(character.birth_date)),
      ...favorites(character.favorites_count),
      ...field('Aparece en', credits((character.media ?? []).map(({ role, media }) => ({
        media, detail: role ? label('characterRole', role) : '',
      }))), false),
    )
    .setFooter({ text: 'Personaje · KanpaiWiki' })
}

export function personEmbed(person: Person): EmbedBuilder {
  return base(person.name.full, person.url, person.image?.medium)
    .setDescription(person.name.native)
    .addFields(
      ...field('Nacimiento', partialDate(person.birth_date)),
      ...field('Fallecimiento', partialDate(person.death_date)),
      ...favorites(person.favorites_count),
      ...field('Personajes', credits((person.characters ?? []).map(({ character, media }) => ({
        media, detail: link(truncate(character.name.full, 50), character.url),
      }))), false),
      ...field('Staff', credits((person.staff ?? []).map(({ roles, media }) => ({
        media, detail: truncate(roles.map(r => label('staffRole', r)).join(', '), 60),
      }))), false),
    )
    .setFooter({ text: 'Persona · KanpaiWiki' })
}

const COMPANY_TYPES: Record<string, string> = { STUDIO: 'Estudio', PUBLISHER: 'Editorial', LICENSOR: 'Licencia', AGENCY: 'Agencia' }

export function companyEmbed(company: Company): EmbedBuilder {
  return base(company.name.romaji, company.url, company.image?.medium)
    .setDescription(company.name.native)
    .addFields(
      ...field('Tipo', company.type && (COMPANY_TYPES[company.type] ?? company.type)),
      ...field('Fundación', partialDate(company.founded)),
      ...field('Cierre', partialDate(company.closed)),
      ...favorites(company.favorites_count),
      ...field('Obras', credits((company.media ?? []).map(({ media }) => ({ media, detail: label('type', media.type) }))), false),
    )
    .setFooter({ text: 'Compañía · KanpaiWiki' })
}

export function userEmbed(user: User, watching: ListEntry[]): EmbedBuilder {
  return base(user.username, user.url, user.avatar?.large ?? user.avatar?.medium)
    .setImage(user.banner)
    .addFields(
      ...field('En KanpaiWiki desde', `<t:${Math.floor(Date.parse(user.created_at) / 1000)}:D>`),
      ...field('Viendo ahora', joinLines(watching.map(entryLine), 1000), false),
    )
    .setFooter({ text: 'Perfil · KanpaiWiki' })
}

function entryLine({ media, progress, score }: ListEntry): string {
  const total = media.type === 'MANGA' ? media.chapters : media.episodes
  const parts = [link(truncate(media.title.romaji, 80), media.url)]
  if (media.type !== 'MOVIE' && progress) parts.push(total ? `${progress}/${total}` : String(progress))
  if (score) parts.push(`★ ${score}`)
  return parts.join(' · ')
}

export function watchingEmbed(entries: ListEntry[], type: MediaType, page: number, lastPage: number): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${listStatusLabel('WATCHING', type)}: ${label('type', type)}`)
    .setColor(color(null))
    .setDescription(entries.length ? joinLines(entries.map(entryLine)) : 'No tienes nada en curso.')
    .setFooter({ text: lastPage > 0 ? `Página ${page + 1} de ${lastPage + 1} · KanpaiWiki` : 'KanpaiWiki' })
}

export function listEmbed(user: User, type: MediaType, status: string | null, entries: ListEntry[], hasMore: boolean): EmbedBuilder {
  const lines = entries.map(entry => status || !entry.status
    ? entryLine(entry)
    : `${entryLine(entry)} · ${listStatusLabel(entry.status, type)}`)

  return base(`Lista de ${user.username}: ${label('type', type)}${status ? ` · ${status}` : ''}`, user.url, user.avatar?.medium)
    .setDescription(lines.length ? joinLines(lines) : 'No hay nada en esta lista.')
    .setFooter({ text: hasMore ? 'Lo último actualizado; el resto, en el perfil · KanpaiWiki' : 'KanpaiWiki' })
}

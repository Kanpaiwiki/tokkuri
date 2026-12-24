import {
  MessageFlags, type AutocompleteInteraction, type ButtonInteraction, type ChatInputCommandInteraction, type Interaction,
  type ModalSubmitInteraction,
} from 'discord.js'
import { ApiError, type KanpaiApi } from './api/client.ts'
import { commands } from './commands/index.ts'
import { UserError, type Services } from './commands/types.ts'

const AUTOCOMPLETE_DELAY_MS = 250

export function errorMessage(error: unknown): string {
  if (error instanceof UserError) return error.message
  if (error instanceof ApiError && error.status === 404) return 'Esa ficha ya no existe en KanpaiWiki.'
  if (error instanceof ApiError && error.status === 429) return 'Me están haciendo muchas consultas a la vez. Prueba en un minuto.'
  return 'KanpaiWiki no responde ahora mismo. Prueba dentro de un rato.'
}

function logUnexpected(name: string, error: unknown) {
  if (error instanceof UserError || (error instanceof ApiError && error.status === 404)) return
  console.error(`[${name}]`, error)
}

async function runCommand(interaction: ChatInputCommandInteraction, api: KanpaiApi, services: Services) {
  const command = commands.get(interaction.commandName)
  if (!command) return

  await interaction.deferReply(command.personal ? { flags: MessageFlags.Ephemeral } : {})
  try {
    await interaction.editReply(await command.run(interaction, api, services))
  } catch (error) {
    logUnexpected(interaction.commandName, error)
    if (command.personal) return void await interaction.editReply({ content: errorMessage(error) })
    // El error solo lo ve quien ha usado el comando. Primero se borra el
    // «pensando…» público: si no, el followUp lo reutilizaría y saldría para todos
    await interaction.deleteReply()
    await interaction.followUp({ content: errorMessage(error), flags: MessageFlags.Ephemeral })
  }
}

async function runButton(interaction: ButtonInteraction, api: KanpaiApi, services: Services) {
  const [name = '', data = ''] = interaction.customId.split(':')
  const command = commands.get(name)
  // Un formulario tiene que ser la primera respuesta: sin defer
  if (command?.modal && data === 'modal') return void await interaction.showModal(command.modal.build())
  if (!command?.button) return

  await interaction.deferUpdate()
  try {
    await interaction.editReply(await command.button(interaction, data, api, services))
  } catch (error) {
    logUnexpected(name, error)
    await interaction.followUp({ content: errorMessage(error), flags: MessageFlags.Ephemeral })
  }
}

async function runModal(interaction: ModalSubmitInteraction, services: Services) {
  const [name = ''] = interaction.customId.split(':')
  const command = commands.get(name)
  if (!command?.modal) return

  await interaction.deferReply({ flags: MessageFlags.Ephemeral })
  try {
    await interaction.editReply(await command.modal.submit(interaction, services))
  } catch (error) {
    logUnexpected(name, error)
    await interaction.editReply({ content: errorMessage(error) })
  }
}

/** Última pulsación de cada usuario: las anteriores no llegan a consultar la API */
const lastKeystroke = new Map<string, string>()

async function runAutocomplete(interaction: AutocompleteInteraction, api: KanpaiApi) {
  const command = commands.get(interaction.commandName)
  if (!command?.autocomplete) return

  const userId = interaction.user.id
  lastKeystroke.set(userId, interaction.id)
  await new Promise(resolve => setTimeout(resolve, AUTOCOMPLETE_DELAY_MS))
  if (lastKeystroke.get(userId) !== interaction.id) return interaction.respond([])
  lastKeystroke.delete(userId)

  try {
    await interaction.respond(await command.autocomplete(interaction, api))
  } catch (error) {
    logUnexpected(`${interaction.commandName}: autocompletado`, error)
    if (!interaction.responded) await interaction.respond([]).catch(() => {})
  }
}

export async function handleInteraction(interaction: Interaction, api: KanpaiApi, services: Services): Promise<void> {
  if (interaction.isChatInputCommand()) await runCommand(interaction, api, services)
  else if (interaction.isAutocomplete()) await runAutocomplete(interaction, api)
  else if (interaction.isButton()) await runButton(interaction, api, services)
  else if (interaction.isModalSubmit()) await runModal(interaction, services)
}

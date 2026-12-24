import type {
  AutocompleteInteraction, ButtonInteraction, ChatInputCommandInteraction, InteractionEditReplyOptions, ModalBuilder,
  ModalSubmitInteraction, RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js'
import type { Accounts } from '../accounts/accounts.ts'
import type { Notifier } from '../accounts/notifier.ts'
import type { KanpaiApi } from '../api/client.ts'

/** Lo que necesitan los comandos de cuenta */
export interface Services { accounts: Accounts, notifier: Notifier }

export interface Command {
  data: RESTPostAPIChatInputApplicationCommandsJSONBody
  /** Usa la cuenta vinculada: la respuesta solo la ve quien lo usa, y sin credenciales de la API no se registra */
  personal?: boolean
  /** Devuelve la respuesta; los errores los traduce handler.ts */
  run: (interaction: ChatInputCommandInteraction, api: KanpaiApi, services: Services) => Promise<InteractionEditReplyOptions>
  autocomplete?: (interaction: AutocompleteInteraction, api: KanpaiApi) => Promise<{ name: string, value: string }[]>
  /** Botones con customId `comando:dato` */
  button?: (interaction: ButtonInteraction, data: string, api: KanpaiApi, services: Services) => Promise<InteractionEditReplyOptions>
  /** Formulario que abre el botón `comando:modal` */
  modal?: {
    build: () => ModalBuilder
    submit: (interaction: ModalSubmitInteraction, services: Services) => Promise<InteractionEditReplyOptions>
  }
}

/** Error con un mensaje pensado para quien usa el comando */
export class UserError extends Error {}

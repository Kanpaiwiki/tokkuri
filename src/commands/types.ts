import type {
  AutocompleteInteraction, ButtonInteraction, ChatInputCommandInteraction, InteractionEditReplyOptions,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js'
import type { KanpaiApi } from '../api/client.ts'

export interface Command {
  data: RESTPostAPIChatInputApplicationCommandsJSONBody
  /** Devuelve la respuesta; los errores los traduce index.ts */
  run: (interaction: ChatInputCommandInteraction, api: KanpaiApi) => Promise<InteractionEditReplyOptions>
  autocomplete?: (interaction: AutocompleteInteraction, api: KanpaiApi) => Promise<{ name: string, value: string }[]>
  /** Botones con customId `comando:dato` */
  button?: (interaction: ButtonInteraction, data: string, api: KanpaiApi) => Promise<InteractionEditReplyOptions>
}

/** Error con un mensaje pensado para quien usa el comando */
export class UserError extends Error {}

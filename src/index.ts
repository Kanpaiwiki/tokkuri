import { Client, Events, GatewayIntentBits } from 'discord.js'
import { KanpaiApi } from './api/client.ts'
import { commands } from './commands/index.ts'
import { config } from './config.ts'
import { handleInteraction } from './handler.ts'

if (!config.discordToken) {
  console.error('Falta DISCORD_TOKEN (ver .env.example)')
  process.exit(1)
}

const api = new KanpaiApi({ baseUrl: config.apiUrl, clientId: config.clientId, clientSecret: config.clientSecret })

// Solo comandos: no hace falta leer mensajes ni miembros. Sin menciones, por
// si un título o un nombre de usuario lleva @everyone
const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } })

client.once(Events.ClientReady, async (ready) => {
  console.log(`Conectado como ${ready.user.tag}`)
  const data = [...commands.values()].map(command => command.data)
  try {
    if (config.guildId) await ready.application.commands.set(data, config.guildId)
    else await ready.application.commands.set(data)
    console.log(`${data.length} comandos registrados ${config.guildId ? 'en el servidor' : 'en todos los servidores'}`)
  } catch (error) {
    console.error('No se han podido registrar los comandos: revisa DISCORD_GUILD_ID y que el bot esté invitado', error)
  }
})

client.on(Events.InteractionCreate, (interaction) => {
  // Interacción caducada, permisos… nunca debe tirar el proceso
  handleInteraction(interaction, api).catch(error => console.error('[interacción]', error))
})

client.on(Events.Error, error => console.error('[discord]', error))

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { client.destroy().finally(() => process.exit(0)) })
}

await client.login(config.discordToken)

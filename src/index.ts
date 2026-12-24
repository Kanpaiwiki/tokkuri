import { Client, Events, GatewayIntentBits } from 'discord.js'
import { Accounts } from './accounts/accounts.ts'
import { Notifier } from './accounts/notifier.ts'
import { Store } from './accounts/store.ts'
import { KanpaiApi } from './api/client.ts'
import { commands } from './commands/index.ts'
import { config } from './config.ts'
import { handleInteraction } from './handler.ts'
import { setLinkedRole } from './roles.ts'

if (!config.discordToken) {
  console.error('Falta DISCORD_TOKEN (ver .env.example)')
  process.exit(1)
}

const api = new KanpaiApi({ baseUrl: config.apiUrl, clientId: config.clientId, clientSecret: config.clientSecret })

// Solo comandos: no hace falta leer mensajes ni miembros. Sin menciones, por
// si un título o un nombre de usuario lleva @everyone
const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } })

// Vincular cuentas necesita la app de KanpaiWiki; sin ella, solo consultas
const accountsEnabled = Boolean(config.clientId && config.clientSecret)
const store = new Store(accountsEnabled ? config.dbPath : ':memory:', config.clientSecret)
const accounts = new Accounts(api, store, config)
const notifier = new Notifier(client, api, accounts, store)
const { guildId, linkedRoleId } = config

if (guildId && linkedRoleId) {
  accounts.onChange = (discordId, linked) => { void setLinkedRole(client, guildId, linkedRoleId, discordId, linked) }
}

client.once(Events.ClientReady, async (ready) => {
  console.log(`Conectado como ${ready.user.tag}`)
  const data = [...commands.values()].filter(command => accountsEnabled || !command.personal).map(command => command.data)
  try {
    if (guildId) await ready.application.commands.set(data, guildId)
    else await ready.application.commands.set(data)
    console.log(`${data.length} comandos registrados ${guildId ? 'en el servidor' : 'en todos los servidores'}`)
  } catch (error) {
    console.error('No se han podido registrar los comandos: revisa DISCORD_GUILD_ID y que el bot esté invitado', error)
  }

  if (!accountsEnabled) return console.log('Sin KW_CLIENT_ID y KW_CLIENT_SECRET: no se pueden vincular cuentas')
  notifier.start()
  // Por si el rol se ha configurado después de vincular cuentas
  if (guildId && linkedRoleId) {
    for (const link of store.all()) await setLinkedRole(client, guildId, linkedRoleId, link.discordId, true)
  }
})

client.on(Events.InteractionCreate, (interaction) => {
  // Interacción caducada, permisos… nunca debe tirar el proceso
  handleInteraction(interaction, api, { accounts, notifier }).catch(error => console.error('[interacción]', error))
})

client.on(Events.Error, error => console.error('[discord]', error))

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { client.destroy().finally(() => process.exit(0)) })
}

await client.login(config.discordToken)

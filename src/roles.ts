import { DiscordAPIError, RESTJSONErrorCodes, type Client } from 'discord.js'

/** Pone o quita el rol de cuenta vinculada. Nunca hace fallar el comando */
export async function setLinkedRole(client: Client, guildId: string, roleId: string, discordId: string, linked: boolean): Promise<void> {
  try {
    const guild = await client.guilds.fetch(guildId)
    if (linked) await guild.members.addRole({ user: discordId, role: roleId, reason: 'Cuenta de KanpaiWiki vinculada' })
    else await guild.members.removeRole({ user: discordId, role: roleId, reason: 'Cuenta de KanpaiWiki desvinculada' })
  } catch (error) {
    // Ya no está en el servidor
    if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) return
    console.error('[roles] Revisa que Tokkuri tenga «Gestionar roles» y que su rol esté por encima', error)
  }
}

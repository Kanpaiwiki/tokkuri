const env = (name: string, fallback = '') => process.env[name]?.trim() || fallback

const siteUrl = env('KW_SITE_URL', 'https://kanpaiwiki.com').replace(/\/+$/, '')

export const config = {
  discordToken: env('DISCORD_TOKEN'),
  guildId: env('DISCORD_GUILD_ID'),
  /** Rol para quien vincula su cuenta; vacío = sin rol */
  linkedRoleId: env('DISCORD_LINKED_ROLE_ID'),
  apiUrl: env('KW_API_URL', 'https://api.kanpaiwiki.com').replace(/\/+$/, ''),
  siteUrl,
  clientId: env('KW_CLIENT_ID'),
  clientSecret: env('KW_CLIENT_SECRET'),
  /** Página de la web que enseña el código; tiene que estar en la app de Ajustes → Desarrollador */
  redirectUri: env('KW_REDIRECT_URI', `${siteUrl}/discord/link`),
  dbPath: env('TOKKURI_DB', './data/tokkuri.db'),
}

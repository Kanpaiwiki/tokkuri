const env = (name: string, fallback = '') => process.env[name]?.trim() || fallback

export const config = {
  discordToken: env('DISCORD_TOKEN'),
  guildId: env('DISCORD_GUILD_ID'),
  apiUrl: env('KW_API_URL', 'https://api.kanpaiwiki.com').replace(/\/+$/, ''),
  siteUrl: env('KW_SITE_URL', 'https://kanpaiwiki.com').replace(/\/+$/, ''),
  clientId: env('KW_CLIENT_ID'),
  clientSecret: env('KW_CLIENT_SECRET'),
}

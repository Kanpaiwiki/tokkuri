# Desarrollo de Tokkuri

Node + TypeScript (sin compilar: Node quita los tipos) y [discord.js](https://discord.js.org).
Solo habla con la **API pública** de KanpaiWiki (`/api/public/v1`), como cualquier app de
terceros: [docs.kanpaiwiki.com](https://docs.kanpaiwiki.com).

Los avisos en canales (episodios, estrenos, tráilers) **no** los manda el bot, sino la API
de Laravel con webhooks: `App\Services\Discord\DiscordAnnouncer` y `DISCORD_WEBHOOK_*`.

## Crear el bot en Discord

1. En el [portal de desarrolladores](https://discord.com/developers/applications), «New
   Application» → **Bot** → copiar el token. No hace falta ningún «Privileged Intent».
2. **Installation** (o OAuth2 → URL Generator): permisos `bot` y `applications.commands`, y
   abrir el enlace para invitarlo. No necesita permisos de servidor.
3. Id del servidor: modo desarrollador en Discord → clic derecho en el servidor → «Copiar ID».

## Ponerlo en marcha

```bash
cp .env.example .env   # DISCORD_TOKEN y DISCORD_GUILD_ID
npm install
npm run dev            # reinicia al guardar
npm run check          # tipos
npm test
```

O con el resto del proyecto, desde la raíz: `COMPOSE_PROFILES=discord` y el token en `.env`.
Mejor una aplicación de Discord aparte para desarrollo: con el mismo token, local y
producción responderían a la vez.

Al arrancar registra los comandos. Con `DISCORD_GUILD_ID` solo en ese servidor.

En local Discord no puede cargar las imágenes (`*.localdev` no es accesible desde fuera).

`npm run labels` actualiza `src/data/labels.json` (géneros, formatos, estados…) desde
`apps/contribuir`; ejecutarlo al cambiar un diccionario.

# Tokkuri — bot de Discord de KanpaiWiki

Comandos de barra para consultar KanpaiWiki desde Discord. Node + TypeScript (sin compilar:
Node quita los tipos) y [discord.js](https://discord.js.org). Solo habla con la **API
pública** (`/api/public/v1`), como cualquier app de terceros.

## Comandos

| Comando | Qué enseña |
|---|---|
| `/anime` `/manga` `/serie` `/pelicula` | Ficha de la obra, con autocompletado |
| `/personaje` `/persona` `/estudio` | Lo mismo para el resto del catálogo |
| `/calendario` | Emisiones por día (hora peninsular), hasta siete días |
| `/perfil` `/lista` | Datos públicos de un usuario |

Los avisos en canales (episodios, estrenos, tráilers) **no** los manda el bot, sino la API
de Laravel con webhooks: `App\Services\Discord\DiscordAnnouncer` y `DISCORD_WEBHOOK_*`.

## Crear el bot en Discord

1. En el [portal de desarrolladores](https://discord.com/developers/applications), «New
   Application» → **Bot** → copiar el token. No hace falta ningún «Privileged Intent».
2. **Installation** (o OAuth2 → URL Generator): permisos `bot` y `applications.commands`, y
   abrir el enlace para invitarlo. No necesita permisos de servidor.
3. Id del servidor: modo desarrollador en Discord → clic derecho en el servidor → «Copiar ID».

## Desarrollo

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

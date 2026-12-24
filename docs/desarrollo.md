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
   abrir el enlace para invitarlo. Solo necesita «Gestionar roles», y únicamente si se usa
   el rol de cuenta vinculada.
3. Id del servidor: modo desarrollador en Discord → clic derecho en el servidor → «Copiar ID».

## Cuentas vinculadas

`/vincular`, `/viendo` y `/avisos` usan OAuth2 con PKCE (`src/accounts/`). Hace falta una app
«con servidor» de Ajustes → Desarrollador, con `KW_SITE_URL/discord/link` como URL de
redirección, y sus credenciales en `KW_CLIENT_ID` y `KW_CLIENT_SECRET`. Sin ellas esos
comandos no se registran.

- El bot no recibe la vuelta de OAuth: la web enseña el código en `/discord/link` y el usuario
  lo pega en Discord. No hay que abrir ningún puerto, y un enlace de `/vincular` enviado a
  otra persona no sirve para quedarse con su cuenta.
- Los tokens se guardan en SQLite (`TOKKURI_DB`), cifrados con una clave derivada del secret
  de la app: si se regenera, hay que volver a vincular las cuentas.
- `/avisos` reenvía las notificaciones de la web sobre obras; se consultan cada 5 minutos.
- `DISCORD_LINKED_ROLE_ID` (opcional): rol para quien vincula su cuenta. El rol de Tokkuri
  tiene que estar por encima.
- En local, la web solo admite URLs de redirección `https://` o de `localhost`: con
  `kanpaiwiki.localdev` hay que crear la app a mano en la base de datos.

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

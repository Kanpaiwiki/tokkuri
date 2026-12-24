import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { Accounts } from '../src/accounts/accounts.ts'
import { nextSeen, pendingNotifications } from '../src/accounts/notifier.ts'
import { Store } from '../src/accounts/store.ts'
import { ApiError, KanpaiApi } from '../src/api/client.ts'
import type { ListEntry, Notification } from '../src/api/types.ts'
import { UserError } from '../src/commands/types.ts'
import { keepOrder, watchingReply } from '../src/commands/watching.ts'

type Reply = { status?: number, body: unknown }

function setup(reply: (path: string, params: URLSearchParams, auth: string | undefined) => Reply) {
  const calls: string[] = []
  const api = new KanpaiApi({
    baseUrl: 'http://api.test', clientId: 'id', clientSecret: 'secreto',
    fetch: async (url, init) => {
      const path = String(url).replace('http://api.test/', '')
      calls.push(path)
      const params = init?.body instanceof URLSearchParams ? init.body : new URLSearchParams()
      const { status = 200, body } = reply(path, params, (init?.headers as Record<string, string>).Authorization)
      return Response.json(body, { status })
    },
  })
  const store = new Store(':memory:', 'secreto')
  const changes: [string, boolean][] = []
  const accounts = new Accounts(api, store, { clientId: 'id', siteUrl: 'https://kw.test', redirectUri: 'https://kw.test/discord/link' })
  accounts.onChange = (id, linked) => changes.push([id, linked])
  return { store, accounts, calls, changes }
}

const ana = { id: 7, username: 'ana' }
const expired = { access: 'viejo', refresh: 'r1', expires: 0 }

test('vincular: el código solo le sirve a quien pidió el enlace', async () => {
  let challenge = ''
  const { accounts, store, changes } = setup((path, params) => {
    if (path !== 'oauth/token') return { body: { data: ana } }
    const ok = params.get('code') === 'abc' && createHash('sha256').update(params.get('code_verifier')!).digest('base64url') === challenge
    return ok ? { body: { access_token: 'a', refresh_token: 'r', expires_in: 3600 } } : { status: 400, body: { error: 'invalid_grant' } }
  })
  const url = new URL(accounts.start('ana'))
  challenge = url.searchParams.get('code_challenge')!
  accounts.start('otra')

  await assert.rejects(accounts.finish('nadie', 'abc'), UserError)
  await assert.rejects(accounts.finish('otra', 'abc'), UserError)
  // Al copiar pueden colarse saltos de línea
  assert.equal((await accounts.finish('ana', ' a\nbc ')).username, 'ana')
  await assert.rejects(accounts.finish('ana', 'abc'), UserError)
  assert.equal(store.tokens('ana')?.refresh, 'r')
  assert.deepEqual(changes, [['ana', true]])
})

test('dos peticiones a la vez gastan un solo refresh token', async () => {
  const { accounts, store, calls } = setup(path => path === 'oauth/token'
    ? { body: { access_token: 'nuevo', refresh_token: 'r2', expires_in: 3600 } } : { body: {} })
  store.save('1', ana, expired)
  assert.deepEqual(await Promise.all([1, 2].map(() => accounts.as('1', async token => token))), ['nuevo', 'nuevo'])
  assert.deepEqual(calls, ['oauth/token'])
  assert.equal(store.tokens('1')?.refresh, 'r2')
})

test('solo se olvida la cuenta si la API rechaza su token', async () => {
  let reply: Reply = { status: 401, body: { error: 'invalid_client' } }
  const { accounts, store, changes } = setup(() => reply)
  store.save('1', ana, expired)

  await assert.rejects(accounts.as('1', async token => token), (e: ApiError) => e.code === 'invalid_client')
  reply = { status: 429, body: { error: 'rate_limited' } }
  await assert.rejects(accounts.as('1', async token => token), ApiError)
  assert.ok(accounts.find('1'))

  reply = { status: 400, body: { error: 'invalid_grant' } }
  await assert.rejects(accounts.as('1', async token => token), UserError)
  assert.equal(accounts.find('1'), null)
  assert.deepEqual(changes, [['1', false]])
})

test('un 401 antes de caducar renueva y reintenta una vez', async () => {
  const { accounts, store } = setup(() => ({ body: { access_token: 'nuevo', refresh_token: 'r2', expires_in: 3600 } }))
  store.save('1', ana, { ...expired, expires: Date.now() + 60_000 })
  const result = await accounts.as('1', async (token) => {
    if (token === 'viejo') throw new ApiError(401, 'unauthenticated', 'x')
    return token
  })
  assert.equal(result, 'nuevo')
})

const notification = (id: string, created_at: string, extra = {}) =>
  ({ id, kind: 'new_episode', read: false, created_at, ...extra }) as Notification

test('avisos: ni repetidos, ni leídos, ni sociales, ni antiguos que reaparecen', () => {
  const seen = nextSeen([notification('b', '2026-12-24T10:00:00Z'), notification('a', '2026-12-24T09:00:00Z')])
  const page = [
    notification('e', '2026-12-24T12:00:00Z'),
    notification('d', '2026-12-24T11:30:00Z', { read: true }),
    notification('c', '2026-12-24T11:00:00Z', { kind: 'new_follower' }),
    notification('c2', '2026-12-24T10:30:00Z'),
    notification('a', '2026-12-24T09:00:00Z'),
    notification('antiguo', '2026-12-20T09:00:00Z'),
  ]
  assert.deepEqual(pendingNotifications(page, seen).map(n => n.id), ['c2', 'e'])
  assert.equal(nextSeen(page, seen).after, '2026-12-24T09:00:00Z')
})

const entry = (id: number, progress: number, episodes: number | null = 12) => ({
  status: 'WATCHING', score: null, progress, media: { id, type: 'ANIME', title: { romaji: `Obra ${id}` }, url: 'https://x.test', episodes },
}) as ListEntry

test('/viendo: tras sumar, las obras siguen en su sitio', () => {
  // La API devuelve primero la recién cambiada (3)
  const order = keepOrder([3, 1, 2, 4, 5, 6].map(id => entry(id, 1)), 0, [1, 2, 3, 4, 5])
  assert.deepEqual(order.map(e => e.media.id), [1, 2, 3, 4, 5, 6])
  const second = keepOrder([7, 1, 2, 3, 4, 5, 6].map(id => entry(id, 1)), 1, [6, 7])
  assert.deepEqual(second.map(e => e.media.id), [1, 2, 3, 4, 5, 6, 7])
})

test('/viendo: no se puede pasar del total, y los ids caben en Discord', () => {
  const reply = watchingReply([entry(1, 12), entry(2, 3), entry(3, 900, null)], 'ANIME', 0)
  const buttons = JSON.parse(JSON.stringify(reply.components)) as { components: { disabled: boolean, custom_id: string }[] }[]
  assert.deepEqual(buttons[0]!.components.map(b => b.disabled), [true, false, false])
  assert.equal(buttons[0]!.components[1]!.custom_id, 'viendo:plus-ANIME-0-2-3')
})

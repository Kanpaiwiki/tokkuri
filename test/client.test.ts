import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiError, KanpaiApi } from '../src/api/client.ts'

type Reply = { status?: number, body: unknown }

function fakeApi(reply: (url: string, init?: RequestInit) => Reply, credentials = {}) {
  const calls: { url: string, init?: RequestInit }[] = []
  const api = new KanpaiApi({
    baseUrl: 'http://api.test',
    ...credentials,
    fetch: async (url, init) => {
      calls.push({ url: String(url), init })
      const { status = 200, body } = reply(String(url), init)
      return Response.json(body, { status })
    },
  })
  return { api, calls }
}

test('las búsquedas repetidas salen de la caché, los errores no', async () => {
  let fail = true
  const { api, calls } = fakeApi(() => fail
    ? { status: 429, body: { error: { code: 'rate_limited', message: 'x' } } }
    : { body: { data: [], meta: {} } })

  await assert.rejects(api.searchMedia('ANIME', 'frieren', 10), (e: ApiError) => e.status === 429 && e.code === 'rate_limited')
  fail = false
  await api.searchMedia('ANIME', 'frieren', 10)
  await api.searchMedia('ANIME', 'frieren', 10)
  assert.equal(calls.length, 2)
  assert.equal(calls[1]!.url, 'http://api.test/api/public/v1/media?type=ANIME&search=frieren&limit=10')
})

test('con credenciales pide un solo token y lo renueva si la API lo rechaza', async () => {
  let tokens = 0
  const { api, calls } = fakeApi((url, init) => {
    if (url.endsWith('/oauth/token')) return { body: { access_token: `t${++tokens}`, expires_in: 3600 } }
    const { Authorization } = init!.headers as Record<string, string>
    return Authorization === 'Bearer t1'
      ? { status: 401, body: { error: { code: 'unauthenticated', message: 'x' } } }
      : { body: { data: { id: 1 } } }
  }, { clientId: 'id', clientSecret: 'secreto' })

  await api.media(1)
  await api.media(2)
  assert.equal(tokens, 2)
  assert.equal(calls.length, 5)
})

test('los nombres de usuario van codificados', async () => {
  const { api, calls } = fakeApi(() => ({ body: { data: {} } }))
  await api.user('../media')
  assert.equal(calls[0]!.url, 'http://api.test/api/public/v1/users/..%2Fmedia')
})

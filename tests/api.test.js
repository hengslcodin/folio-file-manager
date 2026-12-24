import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../server/db.js'
import { createApp } from '../server/app.js'

async function start(db) {
  const server = createApp(db).listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}/api`
  const call = (path, method = 'GET', body) => fetch(base + path, {
    method,
    ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  })
  return { call, stop: () => new Promise(resolve => server.close(resolve)) }
}

test('CRUD works through REST and persists after database restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-'))
  const path = join(dir, 'test.sqlite')
  let db, server
  try {
    db = openDatabase(path)
    server = await start(db)
    const { call } = server
    assert.deepEqual(await (await call('/health')).json(), { status: 'ok' })
    assert.deepEqual(await (await call('/notes')).json(), [])
    const createdResponse = await call('/notes', 'POST', { title: '  Meeting notes  ', content: 'Review design', pinned: false })
    assert.equal(createdResponse.status, 201)
    const created = await createdResponse.json()
    assert.equal(created.title, 'Meeting notes')
    assert.equal(created.pinned, false)
    assert.equal(createdResponse.headers.get('location'), '/api/notes/' + created.id)
    assert.ok(!Number.isNaN(Date.parse(created.created_at)))
    assert.deepEqual(await (await call('/notes/' + created.id)).json(), created)
    const updatedResponse = await call('/notes/' + created.id, 'PATCH', { title: 'Updated', content: 'New text', pinned: true })
    assert.equal(updatedResponse.status, 200)
    const updated = await updatedResponse.json()
    assert.equal(updated.title, 'Updated')
    assert.equal(updated.content, 'New text')
    assert.equal(updated.pinned, true)
    assert.equal(updated.created_at, created.created_at)
    assert.ok(updated.updated_at >= created.updated_at)
    const second = await (await call('/notes', 'POST', { title: 'Second', content: '' })).json()
    assert.deepEqual((await (await call('/notes')).json()).map(note => note.id), [created.id, second.id])
    await server.stop()
    db.close()
    db = openDatabase(path)
    server = await start(db)
    assert.deepEqual(await (await server.call('/notes/' + created.id)).json(), updated)
    const deleted = await server.call('/notes/' + created.id, 'DELETE')
    assert.equal(deleted.status, 204)
    assert.equal(await deleted.text(), '')
    assert.equal((await server.call('/notes/' + created.id)).status, 404)
    assert.deepEqual((await (await server.call('/notes')).json()).map(note => note.id), [second.id])
  } finally {
    if (server) await server.stop()
    if (db) db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('validation rejects bad types, blank titles and oversized values', async () => {
  const db = openDatabase(':memory:')
  const server = await start(db)
  try {
    for (const payload of [
      null, [], {}, { title: ' ', content: '' }, { title: 'a'.repeat(121), content: '' },
      { title: 2, content: '' }, { title: 'Valid' }, { title: 'Valid', content: 2 },
      { title: 'Valid', content: 'a'.repeat(20001) },
      { title: 'Valid', content: '', pinned: 'true' },
      { title: 'Valid', content: '', id: 999 }
    ]) {
      const response = await server.call('/notes', 'POST', payload)
      assert.equal(response.status, 400)
      assert.equal(typeof (await response.json()).error, 'string')
    }
    const boundary = await server.call('/notes', 'POST', { title: 'a'.repeat(120), content: 'b'.repeat(20000) })
    assert.equal(boundary.status, 201)
    const note = await boundary.json()
    assert.equal((await server.call('/notes/' + note.id, 'PATCH', {})).status, 400)
    assert.equal((await server.call('/notes/' + note.id, 'PATCH', { content: null })).status, 400)
    assert.equal((await (await server.call('/notes/' + note.id)).json()).content.length, 20000)
  } finally { await server.stop(); db.close() }
})

test('invalid and missing IDs, error responses and SQL-like content', async () => {
  const db = openDatabase(':memory:')
  const server = await start(db)
  try {
    for (const invalid of ['abc', '0', '-1', '1.2', '99999999999999999']) {
      assert.equal((await server.call('/notes/' + invalid)).status, 400)
    }
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await server.call('/notes/999', method, method === 'PATCH' ? { title: 'X' } : undefined)).status, 404)
    }
    assert.equal((await server.call('/missing')).status, 404)
    const payload = { title: "O'Reilly; DROP TABLE notes; --", content: '<script>alert("x")</script> 中文' }
    const response = await server.call('/notes', 'POST', payload)
    assert.equal(response.status, 201)
    const created = await response.json()
    assert.equal(created.title, payload.title)
    assert.equal(created.content, payload.content)
    const changed = await (await server.call('/notes/' + created.id, 'PATCH', { pinned: true })).json()
    assert.equal(changed.content, payload.content)
    assert.equal(changed.pinned, true)
    assert.equal((await (await server.call('/notes')).json()).length, 1)
  } finally { await server.stop(); db.close() }
})

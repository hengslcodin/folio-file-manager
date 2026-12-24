import { Router } from 'express'

export const MAX_TITLE = 120
export const MAX_CONTENT = 20000

function noteJson(row) {
  return { ...row, pinned: Boolean(row.pinned) }
}

function parseId(value) {
  if (!/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

function validate(body, existing = null) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Send a JSON object with the note fields.' }
  }
  const allowed = new Set(['title', 'content', 'pinned'])
  if (Object.keys(body).some(key => !allowed.has(key))) {
    return { error: 'Only title, content and pinned can be changed.' }
  }
  const title = Object.hasOwn(body, 'title') ? body.title : existing?.title
  const content = Object.hasOwn(body, 'content') ? body.content : existing?.content
  const pinned = Object.hasOwn(body, 'pinned') ? body.pinned : Boolean(existing?.pinned)
  if (typeof title !== 'string' || !title.trim() || title.trim().length > MAX_TITLE) {
    return { error: 'Title is required and must be at most 120 characters.' }
  }
  if (typeof content !== 'string' || content.length > MAX_CONTENT) {
    return { error: 'Content must be text of at most 20,000 characters.' }
  }
  if (typeof pinned !== 'boolean') return { error: 'Pinned must be true or false.' }
  return { value: { title: title.trim(), content, pinned: Number(pinned) } }
}

export function notesRouter(db) {
  const router = Router()
  const list = db.prepare('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC, id DESC')
  const find = db.prepare('SELECT * FROM notes WHERE id = ?')
  const insert = db.prepare('INSERT INTO notes (title, content, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
  const update = db.prepare('UPDATE notes SET title = ?, content = ?, pinned = ?, updated_at = ? WHERE id = ?')
  const remove = db.prepare('DELETE FROM notes WHERE id = ?')

  router.param('id', (req, res, next, value) => {
    const id = parseId(value)
    if (id === null) return res.status(400).json({ error: 'Invalid note ID.' })
    const note = find.get(id)
    if (!note) return res.status(404).json({ error: 'Note not found.' })
    req.note = note
    next()
  })

  router.get('/', (_req, res) => res.json(list.all().map(noteJson)))
  router.get('/:id', (req, res) => res.json(noteJson(req.note)))

  router.post('/', (req, res) => {
    const { value, error } = validate(req.body)
    if (error) return res.status(400).json({ error })
    const now = new Date().toISOString()
    const result = insert.run(value.title, value.content, value.pinned, now, now)
    const note = noteJson(find.get(result.lastInsertRowid))
    res.status(201).location('/api/notes/' + note.id).json(note)
  })

  router.patch('/:id', (req, res) => {
    const { value, error } = validate(req.body, req.note)
    if (error) return res.status(400).json({ error })
    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({ error: 'Provide at least one field to update.' })
    }
    update.run(value.title, value.content, value.pinned, new Date().toISOString(), req.note.id)
    res.json(noteJson(find.get(req.note.id)))
  })

  router.delete('/:id', (req, res) => {
    remove.run(req.note.id)
    res.status(204).end()
  })
  return router
}

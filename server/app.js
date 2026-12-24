import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { notesRouter } from './notes.js'

const defaultDist = fileURLToPath(new URL('../dist', import.meta.url))

export function createApp(db, { distDir = defaultDist } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
    })
    next()
  })
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(express.json({ limit: '256kb' }))
  app.get('/api/health', (_req, res) => {
    db.prepare('SELECT 1').get()
    res.json({ status: 'ok' })
  })
  app.use('/api/notes', notesRouter(db))
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }))
  if (existsSync(resolve(distDir, 'index.html'))) {
    app.use(express.static(distDir, { index: false }))
    app.get('/', (_req, res) => res.sendFile(resolve(distDir, 'index.html')))
  } else {
    app.get('/', (_req, res) => res.status(503).send('Build the frontend with npm run build, or use npm run dev.'))
  }
  app.use((_req, res) => res.status(404).send('Not found.'))
  // Express forwards failed requests to this middleware; never expose SQL or stack traces.
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err)
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' })
    console.error(err)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })
  return app
}

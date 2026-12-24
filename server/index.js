import { openDatabase } from './db.js'
import { createApp } from './app.js'

const db = openDatabase()
const port = Number(process.env.PORT || 3000)
const server = createApp(db).listen(port, '0.0.0.0', () => {
  console.log(`Note workspace listening at http://localhost:${port}`)
})

let stopping = false
function shutdown() {
  if (stopping) return
  stopping = true
  server.close(() => { db.close(); process.exit(0) })
  setTimeout(() => process.exit(1), 5000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

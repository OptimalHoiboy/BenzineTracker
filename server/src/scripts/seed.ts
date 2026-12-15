// Standalone seed runner (same idempotent rows as schema.sql).
// Usage: npm run seed   (normally not needed: openDb seeds on startup)
import { openDb } from '../db/client.ts'

const db = openDb(process.env.DB_PATH || 'data/benzine.db')
console.log('persons:', db.prepare('SELECT COUNT(*) AS n FROM persons').get())
console.log('cars:', db.prepare('SELECT COUNT(*) AS n FROM cars').get())
db.close()

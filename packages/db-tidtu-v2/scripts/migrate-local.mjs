import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Miniflare } from 'miniflare'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(packageRoot, '../..')

const d1Persist = path.join(repoRoot, '.localdata/v3/d1')
const databaseId =
	process.env.CLOUDFLARE_D1_DATABASE_ID ||
	process.env.CLOUDFLARE_DATABASE_ID ||
	'65f3ced5-43a4-4dd9-9626-f3e7ab148549'

const drizzleDir = path.join(packageRoot, 'drizzle')
const migrationFiles = fs
	.readdirSync(drizzleDir, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.sort()
	.map((name) => ({
		name,
		file: path.join(drizzleDir, name, 'migration.sql'),
	}))
	.filter((item) => fs.existsSync(item.file))

fs.mkdirSync(d1Persist, { recursive: true })

const mf = new Miniflare({
	modules: [
		{
			type: 'ESModule',
			path: 'mf-bootstrap.mjs',
			contents: 'export default { fetch() { return new Response("ok"); } }',
		},
	],
	d1Databases: { DB: databaseId, [databaseId]: databaseId },
	d1Persist,
})

try {
	const db = await mf.getD1Database('DB')
	await db
		.prepare(
			`CREATE TABLE IF NOT EXISTS _local_migrations (
				name TEXT PRIMARY KEY,
				applied_at INTEGER NOT NULL
			)`,
		)
		.run()

	for (const migration of migrationFiles) {
		const applied = await db
			.prepare('SELECT name FROM _local_migrations WHERE name = ?')
			.bind(migration.name)
			.first()
		if (applied) {
			console.log(`skip ${migration.name}`)
			continue
		}

		const sql = fs.readFileSync(migration.file, 'utf8')
		const statements = sql
			.split(/--> statement-breakpoint/g)
			.map((s) => s.trim())
			.filter(Boolean)

		try {
			for (const statement of statements) {
				await db.prepare(statement).run()
			}
		} catch (error) {
			const message = error?.cause?.message || error?.message || String(error)
			if (/already exists/i.test(message)) {
				console.warn(`marking ${migration.name} as applied (already exists): ${message}`)
			} else {
				throw error
			}
		}

		await db
			.prepare('INSERT OR IGNORE INTO _local_migrations (name, applied_at) VALUES (?, ?)')
			.bind(migration.name, Date.now())
			.run()

		console.log(`applied ${migration.name}`)
	}
	console.log('local d1 migrations applied')
} finally {
	await mf.dispose()
}

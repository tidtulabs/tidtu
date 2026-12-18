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
	.map((name) => path.join(drizzleDir, name, 'migration.sql'))
	.filter((file) => fs.existsSync(file))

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
	for (const file of migrationFiles) {
		const sql = fs.readFileSync(file, 'utf8')
		const statements = sql
			.split(/--> statement-breakpoint/g)
			.map((s) => s.trim())
			.filter(Boolean)
		for (const statement of statements) {
			await db.prepare(statement).run()
		}
		console.log(`applied ${path.basename(path.dirname(file))}`)
	}
	console.log('local d1 migrations applied')
} finally {
	await mf.dispose()
}

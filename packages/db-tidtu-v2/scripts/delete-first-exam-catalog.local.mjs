import { execFileSync } from 'node:child_process'
import { Miniflare } from 'miniflare'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const wranglerArgs = [
	'exec',
	'wrangler',
	'd1',
	'execute',
	'DB',
	'--local',
	'--persist-to',
	'../../.localdata',
	'--config',
	'wrangler.toml',
]

function run(sql) {
	const out = execFileSync('pnpm', [...wranglerArgs, '--json', '--command', sql], {
		cwd: process.cwd(),
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	return JSON.parse(out)
}

function firstResult(res) {
	return res?.[0]?.results?.[0]
}

const first = firstResult(run('SELECT exam_id FROM exam_list ORDER BY position ASC LIMIT 1'))
const examId = first?.exam_id

if (!examId) {
	console.log('No exam_list row to delete')
	process.exit(0)
}

const fileRow = firstResult(run(`SELECT id, storage_key FROM exam_files WHERE exam_id = '${examId}' LIMIT 1`))
const fileId = fileRow?.id
const storageKey = fileRow?.storage_key

if (fileId) {
	run(`DELETE FROM exam_file_extractions WHERE file_id = ${Number(fileId)}`)
}
run(`DELETE FROM exam_files WHERE exam_id = '${examId}'`)
run(`DELETE FROM exam_list WHERE exam_id = '${examId}'`)
run(`DELETE FROM exam_catalog WHERE exam_id = '${examId}'`)

let r2Deleted = false
if (storageKey) {
	const r2Persist = resolve(process.cwd(), '../../.localdata/v3/r2')
	mkdirSync(r2Persist, { recursive: true })
	const mf = new Miniflare({
		modules: [
			{
				type: 'ESModule',
				path: 'mf-bootstrap.mjs',
				contents: 'export default { fetch() { return new Response("ok"); } }',
			},
		],
		r2Buckets: { TIDTU_FILES: 'tidtu-files' },
		r2Persist,
	})
	try {
		const bucket = await mf.getR2Bucket('TIDTU_FILES')
		await bucket.delete(String(storageKey))
		r2Deleted = true
	} finally {
		await mf.dispose()
	}
}

console.log(JSON.stringify({ deletedExamId: examId, deletedFileId: fileId || null, storageKey: storageKey || null, r2Deleted }, null, 2))

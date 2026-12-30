import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run(['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json'])
run(['--test', ...readdirSync('tests').filter((file) => file.endsWith('.test.cjs')).map((file) => `tests/${file}`)])

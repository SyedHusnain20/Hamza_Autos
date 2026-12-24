// Runs Vitest inside Electron's Node, so better-sqlite3 uses the same build as the app
import { spawnSync } from 'node:child_process'
import electron from 'electron'
const r = spawnSync(electron, ['node_modules/vitest/vitest.mjs', 'run', 'tests/unit', 'tests/property'],
  { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
process.exit(r.status ?? 1)

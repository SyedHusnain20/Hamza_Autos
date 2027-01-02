// Opens the packaged app once: proves the database, preload and screens work inside the installer build.
// Only for the build server, because the packaged app uses the real data folder.
import { _electron } from '@playwright/test'
import { resolve } from 'node:path'

if (!process.env.CI) throw new Error('Run this only on the build server.')
const app = await _electron.launch({ executablePath: resolve(process.argv[2] ?? 'dist/win-unpacked/Auto Parts Khata.exe') })
try {
  const page = await app.firstWindow()
  await page.getByRole('heading', { name: 'Set up Auto Parts Khata' }).waitFor({ timeout: 30_000 })
  console.log('Packaged app opened on the setup screen.')
} finally {
  await app.close()
}

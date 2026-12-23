import { _electron, expect, test } from '@playwright/test'
test('app starts and answers ping', async () => {
  const app = await _electron.launch({ args: ['.'] })
  const page = await app.firstWindow()
  await expect(page.getByText(/SQLite .* ready \(wal\)/)).toBeVisible()
  await app.close()
})

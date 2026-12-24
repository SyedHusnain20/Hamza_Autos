import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))

test('first run, lock on relaunch, recovery, backup and restore', async () => {
  test.setTimeout(90_000)
  const data = dir(), folder = dir()
  const launch = async () => {
    const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: data } as Record<string, string> })
    return { app, page: await app.firstWindow() }
  }
  const password = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value)

  let { app, page } = await launch()
  await page.getByLabel('First folder (for example OneDrive)').fill(folder)
  await password(page, 'Password (at least 6 characters)', 'secret1')
  await password(page, 'Type it again', 'secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  const code = await page.getByTestId('recovery-code').innerText()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w?.minimize(); w?.restore() })
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await app.close()
  expect(readdirSync(folder)).toHaveLength(1) // backed up on close

  ;({ app, page } = await launch())
  await password(page, 'Password', 'wrong-one')
  await page.getByRole('button', { name: 'Open' }).click()
  await expect(page.getByRole('alert')).toContainText('not correct')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByLabel('Recovery code').fill(code)
  await password(page, 'New password', 'secret2')
  await password(page, 'Type it again', 'secret2')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByLabel('Go to screen').fill('sett')
  await page.getByLabel('Go to screen').press('Enter')
  // Each backup is a new file, so wait until the one made now is in the list
  const restores = page.getByRole('button', { name: 'Restore', exact: true })
  await expect(restores.first()).toBeVisible()
  const before = await restores.count()
  await page.getByRole('button', { name: 'Back up now' }).click()
  await expect(page.getByText('Backup saved')).toBeVisible()
  await expect(restores).toHaveCount(before + 1)
  await restores.first().click()
  await page.getByRole('button', { name: 'Replace data' }).click()
  await password(page, 'Password', 'secret2')
  await page.getByRole('button', { name: 'Open' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.close()
})

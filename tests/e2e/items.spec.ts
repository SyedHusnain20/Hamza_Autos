import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))

test('items: keyboard entry, duplicate refused, search, history and rename', async () => {
  test.setTimeout(90_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('link', { name: 'Items', exact: true }).click()
  await page.getByRole('button', { name: 'New item' }).click()
  await page.getByLabel('New warehouse').fill('Shop')
  await page.getByLabel('New warehouse').press('Enter')
  await expect(page.getByLabel('Shop', { exact: true })).toBeChecked()

  const type = async (label: string, text: string) => {
    await expect(page.getByLabel(label, { exact: true })).toBeFocused()
    await page.keyboard.type(text)
    await page.keyboard.press('Enter')
  }
  const name = page.getByLabel('Name', { exact: true })
  await name.focus()
  await type('Name', 'Bearing')
  await type('Company', 'NSK')
  await type('Code', '10-B80')
  await type('Description (optional)', 'Corolla GLI front')
  await expect(page.getByLabel('Shop', { exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await type('Opening quantity', '10')
  await type('Cost per piece (Rs.)', '100')
  await page.keyboard.press('Control+Enter')

  // The form stays, keeps name and company, and is ready for the next code
  await expect(page.getByLabel('Code', { exact: true })).toBeFocused()
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue('')
  await expect(name).toHaveValue('Bearing')
  await page.keyboard.type('10-b80')
  await page.keyboard.press('Control+Enter')
  await expect(page.getByRole('alert')).toContainText('already exists')
  await page.getByRole('button', { name: 'Close' }).first().click()

  await page.getByLabel('Code', { exact: true }).fill('48x48')
  await page.getByLabel('Opening quantity').fill('2')
  await page.getByRole('button', { name: 'Save and close' }).click()
  await page.getByRole('button', { name: 'Save without cost' }).click()

  await expect(page.getByTestId('item-count')).toHaveText('2 items')
  await page.screenshot({ path: 'test-results/items.png' })
  await page.getByLabel('Search items').fill('gli bear')
  await expect(page.getByTestId('item-count')).toHaveText('1 item')
  await page.getByTestId('item-row').click()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(page.getByRole('cell', { name: 'Opening stock' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to items' }).click()

  await page.getByRole('tab', { name: 'Companies' }).click()
  await page.getByRole('button', { name: 'Rename' }).click()
  await page.getByLabel('New name').fill('Koyo')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('tab', { name: 'Items' }).click()
  await page.getByLabel('Search items').fill('koyo')
  await expect(page.getByTestId('item-count')).toHaveText('2 items')
  await page.getByTestId('item-row').first().click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.screenshot({ path: 'test-results/form.png' })
  await app.close()
})

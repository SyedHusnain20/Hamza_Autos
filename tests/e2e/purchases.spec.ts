import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))

test('purchase with quick-added supplier and item, khata, then void', async () => {
  test.setTimeout(90_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('link', { name: 'Purchases' }).click()
  await page.getByRole('button', { name: 'New purchase' }).click()
  await page.getByRole('button', { name: 'New supplier' }).click()
  await page.getByLabel('Supplier name').fill('Karachi Traders')
  await page.getByRole('button', { name: 'Save supplier' }).click()
  await expect(page.getByLabel('Supplier', { exact: true })).not.toHaveValue('')

  await page.getByRole('button', { name: 'New item' }).click()
  await page.getByLabel('New warehouse').fill('Shop')
  await page.getByLabel('New warehouse').press('Enter')
  await page.getByLabel('Name', { exact: true }).fill('Bearing')
  await page.getByLabel('Company', { exact: true }).fill('NSK')
  await page.getByLabel('Code', { exact: true }).fill('6204')
  await expect(page.getByLabel('Opening quantity')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save and use' }).click()

  // Keyboard: quantity, cost, back to the item box
  await expect(page.getByLabel('Quantity of Bearing - NSK - 6204')).toBeFocused()
  await page.keyboard.type('10')
  await page.keyboard.press('Enter')
  await page.keyboard.type('1200')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Add item')).toBeFocused()
  await page.keyboard.type('6204')
  await expect(page.getByRole('button', { name: /0 in stock/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Quantity of Bearing - NSK - 6204')).toHaveCount(1)
  await expect(page.getByTestId('total')).toHaveText('Total: Rs. 12,000')
  await page.getByLabel('Paid now (Rs.)').fill('4000')
  await page.screenshot({ path: 'test-results/purchase.png' })
  await page.keyboard.press('Control+Enter')
  await expect(page.getByRole('heading', { name: 'PU-000001' })).toBeVisible()

  await page.getByRole('link', { name: 'Suppliers' }).click()
  await page.getByRole('button', { name: /Karachi Traders/ }).click()
  await expect(page.getByTestId('balance')).toHaveText('We owe Rs. 8,000')

  await page.getByRole('link', { name: 'Purchases' }).click()
  await page.getByRole('button', { name: 'PU-000001' }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByLabel('The supplier keeps it as our advance').check()
  await page.getByRole('button', { name: 'Void this purchase' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()
  await page.getByRole('link', { name: 'Suppliers' }).click()
  await expect(page.getByRole('button', { name: /Advance with supplier Rs\. 4,000/ })).toBeVisible()
  await app.close()
})

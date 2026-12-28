import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const day = (back: number) => new Date(Date.now() + 5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10)

test('customer list: table, sort choice, a row opens the profile', async () => {
  test.setTimeout(120_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('First day of use').fill(day(5))
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('Profit today')).toContainText('Rs. 0')
  await page.evaluate(async (yesterday) => {
    const api = (window as unknown as { api: { call: (c: string, i: unknown) => Promise<{ data: { id: number } }> } }).api
    const make = async (name: string, phone: string) =>
      (await api.call('customers.create', { name, phone, openingBalancePaisa: 500_000 })).data.id
    const amir = await make('Amir', '0300111')
    await make('Zahid', '0300222')
    await api.call('payments.create', { direction: 'in', partyType: 'customer', partyId: amir,
      amountPaisa: 100_000, method: 'cash', businessDate: yesterday, note: '' })
  }, day(1))

  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  const list = page.getByRole('table', { name: 'customers' })
  await expect(list.getByRole('columnheader')).toHaveText(['Name', 'Contact', 'Owes us'])
  // Zahid was added today; Amir's last activity was yesterday
  await expect(list.locator('tbody tr')).toHaveText([/Zahid.*0300222.*Owes us Rs\. 5,000/, /Amir.*0300111.*Owes us Rs\. 4,000/])
  await page.getByLabel('Sort by').selectOption('name')
  await expect(list.locator('tbody tr')).toHaveText([/Amir/, /Zahid/])
  await page.getByLabel('Search customers').fill('nobody')
  await expect(page.getByText('No customer matches the search.')).toBeVisible()
  await page.getByLabel('Search customers').fill('0300222')
  await page.screenshot({ path: 'test-results/customers.png' })
  await list.getByRole('cell', { name: '0300222' }).click()
  await expect(page.getByTestId('balance')).toContainText('Rs. 5,000')
  await page.screenshot({ path: 'test-results/profile.png', fullPage: true })
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Backups' })).toBeVisible()
  await page.screenshot({ path: 'test-results/settings.png', fullPage: true })
  await app.close()
})

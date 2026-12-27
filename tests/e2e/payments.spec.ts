import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const day = (back: number) => new Date(Date.now() + 5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10)

test('paying a supplier on his profile: earlier date, day book, profit untouched', async () => {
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
  await page.evaluate(async () => {
    const api = (window as unknown as { api: { call: (c: string, i: unknown) => Promise<unknown> } }).api
    await api.call('suppliers.create', { name: 'Ahmed', openingBalancePaisa: 10_000_000 })
  })

  await page.getByRole('link', { name: 'Suppliers', exact: true }).click()
  await page.getByRole('button', { name: /Ahmed/ }).click()
  const panel = page.getByRole('region', { name: 'Make a payment' })
  const balance = page.getByTestId('balance')
  await expect(balance).toHaveText('We owe Rs. 100,000')
  await panel.getByLabel('Date').fill(day(1))
  await panel.getByLabel('Method').selectOption('bank')
  await panel.getByLabel('Amount (Rs.)').fill('100000')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(panel.getByRole('alert')).toContainText('not today')
  await panel.getByRole('button', { name: 'Save anyway' }).click()
  await expect(balance).toHaveText('Nothing due')
  await expect(page.getByTestId('payment-hint')).toContainText('will create an advance')
  await expect(panel.getByLabel('Date')).toHaveValue(day(0))

  // A wrong statement range must not leave the old balance on screen
  await page.getByLabel('From', { exact: true }).fill(day(0))
  await page.getByLabel('To', { exact: true }).fill(day(2))
  await panel.getByLabel('Amount (Rs.)').fill('1000')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await panel.getByRole('button', { name: 'Save anyway' }).click()
  await expect(balance).toHaveText('Advance with supplier Rs. 1,000')
  await panel.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Advance received back' })
  await panel.getByLabel('Amount (Rs.)').fill('1000')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(balance).toHaveText('Nothing due')

  await page.getByRole('link', { name: 'Daily ledger', exact: true }).click()
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByTestId('Paid to suppliers')).toContainText('100,000')
  await expect(page.getByTestId('Profit on sales')).toContainText('Rs. 0')
  await expect(page.getByTestId('Profit after expenses')).toContainText('Rs. 0')
  await app.close()
})

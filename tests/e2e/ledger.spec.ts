import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const day = (back: number) => new Date(Date.now() + 5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10)

test('expense with warnings, day book, close day, profit and loss, dashboard, back-dated purchase', async () => {
  test.setTimeout(120_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('First day of use').fill(day(5))
  await page.getByLabel('Cash', { exact: true }).fill('1000')
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('Cash in hand')).toContainText('Rs. 1,000')

  // A sale and a purchase, made through the app's own commands
  await page.evaluate(async (today) => {
    const api = (window as unknown as { api: { call: (c: string, i: unknown) => Promise<{ ok: boolean; data: { id: number } }> } }).api
    const make = async (channel: string, input: unknown) => {
      const reply = await api.call(channel, input)
      if (!reply.ok) throw new Error(JSON.stringify(reply))
      return reply.data.id
    }
    const master = (kind: string, name: string) => make('masters.create', { kind, name })
    const itemId = await make('items.create', {
      nameId: await master('item_names', 'Bearing'), companyId: await master('companies', 'NSK'),
      code: '6204', warehouseIds: [await master('warehouses', 'Shop')], openingQty: 10, openingUnitCostPaisa: 10000
    })
    await make('customers.create', { name: 'Ali' })
    await make('suppliers.create', { name: 'Karachi Traders' })
    await make('sales.create', { customerId: 2, businessDate: today, receivedPaisa: 20000, lines: [{ itemId, qty: 3, unitPricePaisa: 15000 }] })
  }, day(0))

  // An expense bigger than the cash held, dated yesterday: one warning, then saved
  await page.getByRole('link', { name: 'Expenses' }).click()
  await page.getByRole('button', { name: 'New expense' }).click()
  await page.getByLabel('Category').selectOption({ label: 'Rent' })
  await page.getByLabel('Amount (Rs.)').fill('5000')
  await page.getByLabel('Date').fill(day(1))
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByRole('alert')).toContainText('more than the Rs. 1,200')
  await expect(page.getByRole('alert')).toContainText('not today')
  await page.getByRole('button', { name: 'Save anyway' }).click()
  await page.getByRole('button', { name: 'Void EX-000001' }).click()
  await page.getByLabel('Reason').fill('typed wrong')
  await page.getByRole('button', { name: 'Void this expense' }).click()
  await expect(page.getByRole('cell', { name: 'VOID' })).toBeVisible()
  await page.getByRole('button', { name: 'New expense' }).click()
  await page.getByLabel('Category').selectOption({ label: 'Transport' })
  await page.getByLabel('Amount (Rs.)').fill('20')
  await page.getByRole('button', { name: 'Save expense' }).click()

  await page.getByRole('link', { name: 'Daily ledger' }).click()
  await expect(page.getByTestId('Credit given')).toContainText('250')
  await expect(page.getByTestId('Net profit')).toContainText('130')
  await page.getByLabel('Cash counted (Rs.)').fill('1170')
  await expect(page.getByText('Short by Rs. 10')).toBeVisible()
  await page.getByRole('button', { name: 'Close day' }).click()
  await expect(page.getByTestId('closing')).toContainText('expected Rs. 1,180, counted Rs. 1,170')
  await page.screenshot({ path: 'test-results/ledger.png', fullPage: true })
  await page.getByRole('button', { name: 'Profit and loss' }).click()
  await page.getByRole('button', { name: 'Today' }).click()
  await expect(page.getByTestId('pl Net profit')).toContainText('130')

  await page.getByRole('link', { name: 'Purchases' }).click()
  await page.getByRole('button', { name: 'New purchase' }).click()
  await page.getByLabel('Supplier', { exact: true }).selectOption({ label: 'Karachi Traders' })
  await page.getByLabel('Date').fill(day(1))
  await page.getByLabel('Add item').fill('6204')
  await expect(page.getByRole('button', { name: /6204/ })).toBeVisible()
  await page.getByLabel('Add item').press('Enter')
  await page.getByLabel(/^Quantity of/).fill('1')
  await page.getByLabel(/^Cost of/).fill('100')
  await page.getByRole('button', { name: 'Save purchase' }).click()
  await page.getByRole('button', { name: `Save on ${day(1)}` }).click()
  await expect(page.getByText('Purchase saved')).toBeVisible()

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByTestId('Cash in hand')).toContainText('Rs. 1,180')
  await expect(page.getByTestId('Customers owe us')).toContainText('Rs. 250')
  await expect(page.getByTestId('We owe suppliers')).toContainText('Rs. 100')
  await page.screenshot({ path: 'test-results/dashboard.png' })

  // Changing opening cash asks first
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Cash', { exact: true }).fill('900')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByRole('alert')).toContainText('Rs. 1,000 to Rs. 900')
  await page.getByRole('button', { name: 'Save anyway' }).click()
  await expect(page.getByText('Settings saved')).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByTestId('Cash in hand')).toContainText('Rs. 1,080')
  await app.close()
})

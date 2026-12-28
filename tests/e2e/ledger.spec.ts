import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const day = (back: number) => new Date(Date.now() + 5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10)

test('expenses in the day book, day book, profit, dashboard links, back-dated purchase', async () => {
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
    await make('sales.create', { customerId: 1, businessDate: today, receivedPaisa: 15000, lines: [{ itemId, qty: 1, unitPricePaisa: 15000 }] })
  }, day(0))

  // There is no Expenses page any more
  await expect(page.getByRole('link', { name: 'Expenses', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Daily ledger', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Add expense' })
  const list = page.getByRole('region', { name: 'Expenses', exact: true })
  const after = page.getByTestId('Profit after expenses')

  // A typed amount does not follow the user to another day
  await panel.getByLabel('Amount (Rs.)').fill('999')
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(panel.getByRole('button', { name: `Add expense on ${day(1)}` })).toBeVisible()
  await expect(panel.getByLabel('Amount (Rs.)')).toHaveValue('')

  // Yesterday: one warning, then saved on yesterday
  await panel.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Rent' })
  await panel.getByLabel('Amount (Rs.)').fill('5000')
  await panel.getByRole('button', { name: `Add expense on ${day(1)}` }).click()
  await expect(panel.getByRole('alert')).toContainText('not today')
  await expect(list).toContainText('None.')
  await panel.getByRole('button', { name: `Add anyway on ${day(1)}` }).click()
  await expect(list).toContainText('Rent')
  await expect(page.getByTestId('Profit on sales')).toContainText('Rs. 0')
  await expect(after).toContainText('Rs. -5,000')

  // Voiding needs a reason and gives the profit back
  await list.getByRole('button', { name: 'Void EX-000001' }).click()
  await page.getByLabel('Reason').fill('typed wrong')
  await page.getByRole('button', { name: 'Void this expense' }).click()
  await expect(list.getByRole('cell', { name: 'VOID' })).toBeVisible()
  await expect(after).toContainText('Rs. 0')

  // Today: no warning, with a category made on the spot and then renamed
  await page.getByRole('button', { name: 'Today' }).click()
  await expect(list).toContainText('None.')
  await panel.getByRole('button', { name: 'New category' }).click()
  await panel.getByLabel('New category name').fill('Tea')
  await panel.getByLabel('New category name').press('Enter')
  await expect(panel.getByRole('combobox', { name: 'Category' })).toContainText('Tea')
  await panel.getByRole('button', { name: 'Manage categories' }).click()
  await expect(page.getByRole('button', { name: 'Archive' })).toHaveCount(0)
  await page.getByRole('listitem').filter({ hasText: 'Tea' }).getByRole('button', { name: 'Rename' }).click()
  await page.getByLabel('New name').fill('Tea and food')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Back to day book' }).click()
  await panel.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Tea and food' })
  await panel.getByLabel('Amount (Rs.)').fill('20')
  await panel.getByRole('button', { name: `Add expense on ${day(0)}` }).click()
  await expect(list).toContainText('Tea and food')
  await expect(page.getByTestId('Profit on sales')).toContainText('Rs. 200')
  await expect(after).toContainText('Rs. 180')

  // Before the first day of use nothing can be added
  await page.getByLabel('Day', { exact: true }).fill(day(6))
  await expect(page.getByRole('alert')).toContainText('before the first day of use')
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Today' }).click()

  await expect(page.getByTestId('Counter sales')).toContainText('150')
  await expect(page.getByTestId('Khata sales')).toContainText('450')
  await expect(page.getByRole('region', { name: 'Khata sales' })).toContainText('Ali')
  await expect(page.getByRole('region', { name: 'Counter sales' })).toContainText('SL-000002')
  await expect(page.getByRole('button', { name: 'Close day' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Transfers and owner money' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/ledger.png', fullPage: true })
  await page.getByRole('button', { name: 'Profit', exact: true }).click()
  await page.getByRole('button', { name: 'Today' }).click()
  await expect(page.getByTestId('pl Profit on sales')).toContainText('200')
  await expect(page.getByTestId('pl Profit after expenses')).toContainText('180')

  await page.getByRole('link', { name: 'Suppliers', exact: true }).click()
  await page.getByRole('button', { name: /Karachi Traders/ }).click()
  const buy = page.getByRole('region', { name: 'Add purchase' })
  await buy.getByLabel('Date').fill(day(1))
  await buy.getByLabel('Add item').fill('6204')
  await expect(buy.getByRole('button', { name: /in stock/ })).toBeVisible()
  await buy.getByLabel('Add item').press('Enter')
  await buy.getByLabel('Quantity').fill('1')
  await buy.getByLabel('Cost per piece (Rs.)').fill('100')
  await buy.getByRole('button', { name: 'Add purchase' }).click()
  await expect(buy.getByRole('alert')).toContainText('not today')
  await buy.getByRole('button', { name: 'Add anyway' }).click()
  await expect(page.getByText('Purchase added')).toBeVisible()

  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByTestId('Profit today')).toContainText('Rs. 200')
  await expect(page.getByTestId('Sales today')).toContainText('Rs. 600')
  await expect(page.getByTestId('Expenses today')).toContainText('Rs. 20')
  await expect(page.getByTestId('Profit after expenses')).toContainText('Rs. 180')
  await expect(page.getByTestId('Customers owe us')).toContainText('Rs. 250')
  await expect(page.getByTestId('We owe suppliers')).toContainText('Rs. 100')
  await expect(page.getByText(/Cash in hand/)).toHaveCount(0)
  await page.screenshot({ path: 'test-results/dashboard.png' })
  await page.getByTestId('Sales today').getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Counter sale', level: 1 })).toBeVisible()
  await expect(page.getByRole('row', { name: /SL-000002/ })).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await page.getByTestId('Expenses today').getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Daily ledger', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await page.getByTestId('Customers owe us').getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Customers', level: 1 })).toBeVisible()

  // Changing the first day of use asks first; there is no opening cash any more
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('Cash', { exact: true })).toHaveCount(0)
  await page.getByLabel('First day of use').fill(day(6))
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByRole('alert')).toContainText(`${day(5)} to ${day(6)}`)
  await page.getByRole('button', { name: 'Save anyway' }).click()
  await expect(page.getByText('Settings saved')).toBeVisible()
  await app.close()
})

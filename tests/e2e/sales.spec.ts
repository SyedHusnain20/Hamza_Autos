import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10)

test('counter sale: out of stock, discount, print, list and void; payments on an earlier sale', async () => {
  test.setTimeout(120_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  // Two items with no stock, made through the app's own commands
  await page.evaluate(async () => {
    const api = (window as unknown as { api: { call: (c: string, i: unknown) => Promise<{ data: { id: number } }> } }).api
    const make = async (kind: string, name: string) => (await api.call('masters.create', { kind, name })).data.id
    const nameId = await make('item_names', 'Bearing'), companyId = await make('companies', 'NSK')
    const warehouseIds = [await make('warehouses', 'Shop')]
    for (const code of ['6204', '6205']) await api.call('items.create', { nameId, companyId, code, warehouseIds })
  })

  // The final menu: Sales and Purchases are gone
  await expect(page.getByRole('navigation').getByRole('link')).toHaveText(['Dashboard', 'Customers', 'Suppliers', 'Counter sale',
    'Items', 'Bills', 'Daily ledger', 'Reports', 'Settings'])
  await page.getByRole('link', { name: 'Counter sale', exact: true }).click()
  await page.getByRole('button', { name: 'New counter sale' }).click()
  await expect(page.getByRole('combobox', { name: 'Customer' })).toHaveCount(0)

  // Out of stock: fix the count
  await page.getByLabel('Add item').fill('6204')
  await expect(page.getByRole('button', { name: /Out of stock/ })).toBeVisible()
  await page.getByLabel('Add item').press('Enter')
  await page.getByRole('button', { name: 'Fix stock' }).click()
  await page.getByLabel('Pieces').fill('10')
  await page.getByLabel('Cost per piece').fill('100')
  await page.getByRole('button', { name: 'Save correction' }).click()

  await expect(page.getByLabel('Quantity of Bearing - NSK - 6204')).toBeFocused()
  await page.keyboard.type('4')
  await page.keyboard.press('Enter')
  await page.keyboard.type('90')
  await expect(page.getByText('Below cost', { exact: true })).toBeVisible()
  await page.getByLabel('Price of Bearing - NSK - 6204').fill('500')
  await expect(page.getByTestId('profit')).toContainText('Rs. 1,600')

  // Out of stock: buy it here, from a supplier added on the spot, keeping the half-entered sale
  await page.getByLabel('Add item').fill('6205')
  await expect(page.getByRole('button', { name: /Out of stock/ })).toBeVisible()
  await page.getByLabel('Add item').press('Enter')
  await page.getByRole('button', { name: 'Add purchase' }).click()
  await page.getByRole('button', { name: 'New supplier' }).click()
  await page.getByLabel('Supplier name').fill('Karachi Traders')
  await page.getByRole('button', { name: 'Save supplier' }).click()
  await expect(page.getByRole('combobox', { name: /^Supplier/ })).not.toHaveValue('0')
  await page.getByLabel('Quantity', { exact: true }).fill('5')
  await page.getByLabel('Cost per piece (Rs.)').fill('200')
  await page.getByRole('button', { name: 'Add purchase' }).click()
  await expect(page.getByLabel('Quantity of Bearing - NSK - 6204')).toHaveValue('4')
  await page.getByLabel('Quantity of Bearing - NSK - 6205').fill('1')
  await page.getByLabel('Price of Bearing - NSK - 6205').fill('300')

  await page.getByLabel('Discount (Rs.)').fill('100')
  await expect(page.getByTestId('total')).toHaveText('Total: Rs. 2,200')
  await expect(page.getByTestId('profit')).toContainText('Rs. 1,600')
  await expect(page.getByText('Walk-in pays in full: Rs. 2,200')).toBeVisible()
  await page.screenshot({ path: 'test-results/sale.png', fullPage: true })
  await page.getByLabel('Price of Bearing - NSK - 6205').press('Control+Enter')
  await expect(page.getByRole('heading', { name: 'SL-000001' })).toBeVisible()
  await expect(page.getByTestId('sale-profit')).toContainText('Rs. 1,600')
  await expect(page.getByText('Discount: Rs. 100')).toBeVisible()
  await expect(page.getByText('Received on the bill: Rs. 2,200')).toBeVisible()

  await page.getByRole('button', { name: 'Copy as picture' }).click()
  await expect(page.getByText('Picture copied')).toBeVisible()
  const picture = await app.evaluate(async ({ clipboard }) => {
    const [item] = await clipboard.read()
    return Buffer.from(await (await item!.getType('image/png') as Blob).arrayBuffer()).toString('base64')
  })
  expect(picture.length).toBeGreaterThan(5000)
  const { writeFileSync } = await import('node:fs')
  writeFileSync('test-results/bill-picture.png', Buffer.from(picture, 'base64'))

  const pdf = join(dir(), 'bill.pdf')
  await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }) }, pdf)
  await page.getByRole('button', { name: 'Save PDF' }).click()
  await expect(page.getByText(`Saved ${pdf}`)).toBeVisible()
  expect(readFileSync(pdf).subarray(0, 4).toString()).toBe('%PDF')

  // The list of counter sales, with its search and dates
  await page.getByRole('button', { name: 'Back to counter sales' }).click()
  const row = page.getByRole('row', { name: /SL-000001/ })
  await expect(row).toContainText('4 × Bearing - NSK - 6204')
  await expect(row).toContainText('2,200')
  await expect(row).toContainText('1,600')
  await page.screenshot({ path: 'test-results/counter.png' })
  const search = page.getByLabel('Search counter sales')
  await search.fill('nothing like this')
  await expect(page.getByText('No counter sales found.')).toBeVisible()
  await search.fill('6205')
  await expect(row).toBeVisible()
  await page.getByRole('button', { name: 'Clear' }).click()
  await page.getByLabel('To', { exact: true }).fill('2020-01-01')
  await expect(page.getByText('No counter sales found.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(row).toBeVisible()

  // The purchase made during the sale waits on the supplier's profile
  await page.getByRole('link', { name: 'Suppliers', exact: true }).click()
  await page.getByRole('button', { name: /Karachi Traders/ }).click()
  await expect(page.getByTestId('balance')).toHaveText(/You owe\s*Rs\. 1,000$/)
  await expect(page.getByRole('region', { name: 'Purchases (unbilled)' })).toContainText('6205')

  // A khata customer with a sale that is not a khata entry, as the old Sales page made them
  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  await page.getByRole('button', { name: 'New customer' }).click()
  await page.getByLabel('Customer name').fill('Ali')
  await page.getByLabel('Opening balance (Rs.)').fill('5000')
  await page.getByRole('button', { name: 'Save customer' }).click()
  await expect(page.getByTestId('balance')).toContainText('Rs. 5,000')
  await page.evaluate(async (today) => {
    type Api = { call: (c: string, i?: unknown) => Promise<{ ok: boolean; data: unknown }> }
    const api = (window as unknown as { api: Api }).api
    const ali = (await api.call('customers.list')).data as { id: number }[]
    const reply = await api.call('sales.create', { customerId: ali[0]!.id, businessDate: today, receivedPaisa: 50_000,
      lines: [{ itemId: 1, qty: 4, unitPricePaisa: 50_000 }] })
    if (!reply.ok) throw new Error(JSON.stringify(reply))
  }, today)
  await page.getByRole('button', { name: 'Back to customers' }).click()
  await page.getByRole('button', { name: /Ali/ }).click()
  await expect(page.getByTestId('balance')).toHaveText(/Owes you\s*Rs\. 6,500$/)

  // Payments are made on the profile; there is no Payments page
  await expect(page.getByRole('link', { name: 'Payments', exact: true })).toHaveCount(0)
  const panel = page.getByRole('region', { name: 'Make a payment' })
  const history = page.getByRole('region', { name: 'Payment history' })
  const balance = page.getByTestId('balance')
  const hint = page.getByTestId('payment-hint')
  await expect(hint).toContainText('Current due is Rs. 6,500')
  await expect(panel.getByRole('combobox', { name: 'Type' }).locator('option')).toHaveCount(1)
  await panel.getByLabel('Amount (Rs.)').fill('1000')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(balance).toHaveText(/Owes you\s*Rs\. 5,500$/)

  // Deleting money taken on a bill warns first
  await history.getByRole('button', { name: 'Delete RC-000002' }).click()
  await expect(history).toContainText('received on bill SL-000002')
  await history.getByRole('button', { name: 'Keep it' }).click()
  // Money entered here waits for a bill: it is deleted from the unbilled list, after a plain yes
  await expect(history.getByRole('button', { name: 'Delete RC-000003' })).toHaveCount(0)
  await expect(history).toContainText('Unbilled')
  const waiting = page.getByRole('region', { name: 'Payments (unbilled)' })
  await waiting.getByRole('button', { name: 'Delete RC-000003' }).click()
  await waiting.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(page.getByText('Payment deleted')).toBeVisible()
  await expect(balance).toHaveText(/Owes you\s*Rs\. 6,500$/)

  // Above the due: one warning, then it becomes an advance that can be given back
  await panel.getByLabel('Amount (Rs.)').fill('7000')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(panel.getByRole('alert')).toContainText('Rs. 500 is more than is due')
  await expect(balance).toHaveText(/Owes you\s*Rs\. 6,500$/)
  await panel.getByRole('button', { name: 'Save anyway' }).click()
  await expect(balance).toHaveText(/Advance\s*Rs\. 500$/)
  await panel.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Give advance back' })
  await panel.getByLabel('Amount (Rs.)').fill('600')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'more than the advance' })).toBeVisible()
  await panel.getByLabel('Amount (Rs.)').fill('500')
  await panel.getByRole('button', { name: 'Record payment' }).click()
  await expect(balance).toContainText('Settled up')
  await expect(history).toContainText('Advance given back')
  await expect(panel.getByRole('combobox', { name: 'Type' }).locator('option')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/payments.png', fullPage: true })

  await page.getByRole('button', { name: 'Statement', exact: true }).click()
  const statementPdf = join(dir(), 'statement.pdf')
  await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }) }, statementPdf)
  await page.getByRole('button', { name: 'Save PDF' }).click()
  await expect(page.getByText(`Saved ${statementPdf}`)).toBeVisible()

  // Voiding the earlier sale from the profile
  await page.getByRole('button', { name: 'Back to profile' }).click()
  await page.getByRole('region', { name: 'Earlier records' }).getByRole('button', { name: 'SL-000002' }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByLabel(/Give back Rs\. 500/).check()
  await page.getByRole('button', { name: 'Void this sale' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()

  // Voiding a counter sale gives the money back
  await page.getByRole('link', { name: 'Counter sale', exact: true }).click()
  await page.getByRole('row', { name: /SL-000001/ }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await expect(page.getByText('Give Rs. 2,200 back to the customer.')).toBeVisible()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByRole('button', { name: 'Void this sale' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()
  await page.getByRole('button', { name: 'Back to counter sales' }).click()
  await expect(page.getByRole('row', { name: /SL-000001/ })).toContainText('VOID')
  await app.close()
})

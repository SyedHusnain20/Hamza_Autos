import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))

test('out of stock, fix stock, sale on credit, picture, PDF, khata, void', async () => {
  test.setTimeout(120_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  // An item with no stock, made through the app's own commands
  await page.evaluate(async () => {
    const api = (window as unknown as { api: { call: (c: string, i: unknown) => Promise<{ data: { id: number } }> } }).api
    const make = async (kind: string, name: string) => (await api.call('masters.create', { kind, name })).data.id
    await api.call('items.create', {
      nameId: await make('item_names', 'Bearing'), companyId: await make('companies', 'NSK'),
      code: '6204', warehouseIds: [await make('warehouses', 'Shop')]
    })
  })

  await page.getByRole('link', { name: 'Sales', exact: true }).click()
  await page.getByRole('button', { name: 'New sale' }).click()
  await page.getByRole('button', { name: 'New customer' }).click()
  await page.getByLabel('Customer name').fill('Ali')
  await page.getByLabel('Opening balance (Rs.)').fill('5000')
  await page.getByRole('button', { name: 'Save customer' }).click()
  await expect(page.getByLabel('Customer', { exact: true })).not.toHaveValue('1')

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
  await page.getByLabel('Received now (Rs.)').fill('500')
  await page.screenshot({ path: 'test-results/sale.png' })
  await page.keyboard.press('Control+Enter')
  await expect(page.getByRole('heading', { name: 'SL-000001' })).toBeVisible()
  await expect(page.getByTestId('sale-profit')).toContainText('Rs. 1,600')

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

  await page.getByRole('link', { name: 'Customers', exact: true }).click()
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
  await history.getByRole('button', { name: 'Delete RC-000001' }).click()
  await expect(history).toContainText('received on bill SL-000001')
  await history.getByRole('button', { name: 'Keep it' }).click()
  // Money entered here waits for a bill: it is deleted from the unbilled list, after a plain yes
  await expect(history.getByRole('button', { name: 'Delete RC-000002' })).toHaveCount(0)
  await expect(history).toContainText('Unbilled')
  const waiting = page.getByRole('region', { name: 'Payments (unbilled)' })
  await waiting.getByRole('button', { name: 'Delete RC-000002' }).click()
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

  await page.getByRole('link', { name: 'Sales', exact: true }).click()
  await page.getByRole('button', { name: 'SL-000001' }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByLabel(/Give back Rs\. 500/).check()
  await page.getByRole('button', { name: 'Void this sale' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()
  await app.close()
})

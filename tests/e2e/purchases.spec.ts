import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10)

test('purchase on the supplier profile with a new item; delete, and void of earlier purchases', async () => {
  test.setTimeout(90_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('link', { name: 'Suppliers', exact: true }).click()
  await page.getByRole('button', { name: 'New supplier' }).click()
  await page.getByLabel('Supplier name').fill('Karachi Traders')
  await page.getByRole('button', { name: 'Save supplier' }).click()

  const buy = page.getByRole('region', { name: 'Add purchase' })
  const pay = page.getByRole('region', { name: 'Make a payment' })
  const bought = page.getByRole('region', { name: 'Purchases (unbilled)' })
  const balance = page.getByTestId('balance')
  await buy.getByRole('button', { name: 'New item' }).click()
  await buy.getByLabel('New warehouse').fill('Shop')
  await buy.getByLabel('New warehouse').press('Enter')
  await buy.getByLabel('Name', { exact: true }).fill('Bearing')
  await buy.getByLabel('Company', { exact: true }).fill('NSK')
  await buy.getByLabel('Code', { exact: true }).fill('6204')
  await expect(buy.getByLabel('Opening quantity')).toHaveCount(0)
  await buy.getByRole('button', { name: 'Save and use' }).click()

  // Keyboard: quantity, cost, back to the item box. Their bill number is kept with the entry
  await expect(buy.getByLabel('Quantity')).toBeFocused()
  await buy.getByLabel('Their bill no. (optional)').fill('B-77')
  await buy.getByLabel('Quantity').fill('10')
  await buy.getByLabel('Quantity').press('Enter')
  await page.keyboard.type('1200')
  await page.keyboard.press('Enter')
  await expect(buy.getByLabel('Add item')).toBeFocused()
  await expect(balance).toHaveText(/You owe\s*Rs\. 12,000$/)
  await expect(bought).toContainText('Their bill B-77')

  await pay.getByLabel('Amount (Rs.)').fill('4000')
  await pay.getByRole('button', { name: 'Record payment' }).click()
  await expect(balance).toHaveText(/You owe\s*Rs\. 8,000$/)
  // Paying more than is due warns first
  await pay.getByLabel('Amount (Rs.)').fill('9000')
  await pay.getByRole('button', { name: 'Record payment' }).click()
  await expect(pay.getByRole('alert')).toContainText('Rs. 1,000 is more than is due')
  await expect(balance).toHaveText(/You owe\s*Rs\. 8,000$/)
  await pay.getByLabel('Amount (Rs.)').fill('')

  // Deleting the entry leaves the money paid as an advance
  await bought.getByRole('button', { name: 'Delete PU-000001' }).click()
  await bought.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(balance).toHaveText(/Advance\s*Rs\. 4,000$/)

  // Purchases that are not khata entries, as the old Purchases page made them
  const oldPurchase = (qty: number, cost: number, paid: number) => page.evaluate(async (input) => {
    type Api = { call: (c: string, i?: unknown) => Promise<{ ok: boolean; data: unknown }> }
    const api = (window as unknown as { api: Api }).api
    const suppliers = (await api.call('suppliers.list')).data as { id: number }[]
    const reply = await api.call('purchases.create', { supplierId: suppliers[0]!.id, businessDate: input.today, paidPaisa: input.paid * 100,
      lines: [{ itemId: 1, qty: input.qty, unitCostPaisa: input.cost * 100 }] })
    if (!reply.ok) throw new Error(JSON.stringify(reply))
  }, { qty, cost, paid, today })
  const reopen = async () => {
    await page.getByRole('button', { name: 'Back to suppliers' }).click()
    await page.getByRole('button', { name: /Karachi Traders/ }).click()
  }
  const earlier = page.getByRole('region', { name: 'Earlier records' })

  // Voiding can only bring back the purchase total
  await oldPurchase(2, 1000, 3000)
  await reopen()
  await expect(balance).toHaveText(/Advance\s*Rs\. 5,000$/)
  await earlier.getByRole('button', { name: 'PU-000002' }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await expect(page.getByText('Rs. 1,000 was paid above this purchase. That part stays paid.')).toBeVisible()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByLabel('The supplier gave Rs. 2,000 back').check()
  await page.screenshot({ path: 'test-results/overpay-void.png', fullPage: true })
  await page.getByRole('button', { name: 'Void this purchase' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()
  await page.getByRole('button', { name: 'Back to profile' }).click()
  await expect(balance).toHaveText(/Advance\s*Rs\. 5,000$/)

  // Or the supplier keeps the money
  await oldPurchase(10, 1200, 4000)
  await reopen()
  await expect(balance).toHaveText(/You owe\s*Rs\. 3,000$/)
  await earlier.getByRole('button', { name: 'PU-000003' }).click()
  await page.getByRole('button', { name: 'Void', exact: true }).click()
  await page.getByLabel('Reason').fill('wrong entry')
  await page.getByLabel('The supplier keeps it (it lowers what we owe, or stays as advance)').check()
  await page.getByRole('button', { name: 'Void this purchase' }).click()
  await expect(page.getByText('Voided because: wrong entry')).toBeVisible()
  await page.getByRole('button', { name: 'Back to profile' }).click()
  await page.getByRole('button', { name: 'Back to suppliers' }).click()
  await expect(page.getByRole('row', { name: /Karachi Traders.*Advance with supplier Rs\. 9,000/ })).toBeVisible()
  await app.close()
})

import { _electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-e2e-'))
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10)

test('returns of counter, khata and earlier records, their voids, stock adjustment', async () => {
  test.setTimeout(120_000)
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, APK_USER_DATA: dir() } as Record<string, string> })
  const page = await app.firstWindow()
  await page.getByLabel('First folder (for example OneDrive)').fill(dir())
  await page.getByLabel('Password (at least 6 characters)', { exact: true }).fill('secret1')
  await page.getByLabel('Type it again', { exact: true }).fill('secret1')
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByLabel('I have written it down').check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.evaluate(async (date) => {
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
    const customerId = await make('customers.create', { name: 'Ali' })
    const supplierId = await make('suppliers.create', { name: 'Karachi Traders' })
    await make('purchases.create', { supplierId, businessDate: date, lines: [{ itemId, qty: 5, unitCostPaisa: 10000 }] })
    // Owes 200 of 300
    await make('sales.create', { customerId, businessDate: date, receivedPaisa: 10000, lines: [{ itemId, qty: 2, unitPricePaisa: 15000 }] })
    // A counter sale, and a khata entry that is not billed yet
    await make('sales.create', { customerId: 1, businessDate: date, receivedPaisa: 15000, lines: [{ itemId, qty: 1, unitPricePaisa: 15000 }] })
    await make('khata.add', { type: 'customer', partyId: customerId, itemId, qty: 1, pricePaisa: 15000, businessDate: date })
  }, today)

  // Sale return: cash is limited to the advance left after the credit
  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  await page.getByRole('button', { name: /Ali/ }).click()
  await page.getByRole('region', { name: 'Earlier records' }).getByRole('button', { name: 'SL-000001' }).click()
  await page.getByRole('button', { name: 'Return items' }).click()
  await page.getByLabel(/^Return pieces of/).fill('3')
  await expect(page.getByRole('alert')).toContainText('cannot return more')
  await page.getByLabel(/^Return pieces of/).fill('2')
  await page.getByLabel('Give cash back').check()
  await expect(page.getByTestId('return-summary')).toContainText('Return value: Rs. 300')
  await expect(page.getByTestId('return-summary')).toContainText('Cash to give back: Rs. 0')
  await page.screenshot({ path: 'test-results/return-form.png' })
  await page.getByRole('button', { name: 'Save return' }).click()
  await expect(page.getByText('SR-000001')).toBeVisible()
  await expect(page.getByText('To void this sale, void its returns first.')).toBeVisible()
  await expect(page.getByTestId('sale-profit')).toContainText('Rs. 0')
  await page.screenshot({ path: 'test-results/sale-returned.png' })
  await page.getByRole('button', { name: 'Void SR-000001' }).click()
  await page.getByLabel('Reason').fill('mistake')
  await page.getByRole('button', { name: 'Void this return' }).click()
  await expect(page.getByText('VOID: mistake')).toBeVisible()
  await expect(page.getByTestId('sale-profit')).toContainText('Rs. 100')

  // An unbilled khata return is voided on the profile, then its entry is deleted
  await page.getByRole('button', { name: 'Back to profile' }).click()
  const sold = page.getByRole('region', { name: 'Sales (unbilled)' })
  await sold.getByRole('button', { name: 'Return SL-000003' }).click()
  await page.getByLabel(/^Return pieces of/).fill('1')
  await page.getByRole('button', { name: 'Save return' }).click()
  const back = page.getByRole('region', { name: 'Returns (unbilled)' })
  await back.getByRole('button', { name: 'Void SR-000002' }).click()
  await back.getByLabel('Reason').fill('mistake')
  await back.getByRole('button', { name: 'Void this return' }).click()
  await expect(back).toHaveCount(0)
  await sold.getByRole('button', { name: 'Delete SL-000003' }).click()
  await sold.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(sold).toContainText('None.')

  // A counter return gives the whole value back, with no choice about cash
  await page.getByRole('link', { name: 'Counter sale', exact: true }).click()
  await page.getByRole('row', { name: /SL-000002/ }).click()
  await page.getByRole('button', { name: 'Return items' }).click()
  await page.getByLabel(/^Return pieces of/).fill('1')
  await expect(page.getByTestId('return-summary')).toContainText('Cash to give back: Rs. 150')
  await expect(page.getByLabel('Give cash back')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save return' }).click()
  await expect(page.getByTestId('sale-profit')).toContainText('Rs. 0')
  await page.getByRole('button', { name: 'Back to counter sales' }).click()
  await expect(page.getByRole('row', { name: /SL-000002/ })).toContainText('1 returned')

  // Purchase return and its void
  await page.getByRole('link', { name: 'Suppliers', exact: true }).click()
  await page.getByRole('button', { name: /Karachi Traders/ }).click()
  await page.getByRole('region', { name: 'Earlier records' }).getByRole('button', { name: 'PU-000001' }).click()
  await page.getByRole('button', { name: 'Return items' }).click()
  await page.getByLabel(/^Return pieces of/).fill('2')
  await expect(page.getByTestId('return-summary')).toContainText('Value: Rs. 200')
  await page.getByRole('button', { name: 'Save return' }).click()
  await page.getByRole('button', { name: 'Void PR-000001' }).click()
  await page.getByLabel('Reason').fill('not sent')
  await page.getByRole('button', { name: 'Void this return' }).click()
  await expect(page.getByText('VOID: not sent')).toBeVisible()

  // Fix stock, then find it in the adjustments list, see history, void it
  await page.getByRole('link', { name: 'Items', exact: true }).click()
  await page.getByTestId('item-row').click()
  await page.getByRole('button', { name: 'Fix stock' }).click()
  await page.getByLabel('Change', { exact: true }).selectOption('remove')
  await page.getByLabel('Pieces').fill('1')
  await page.getByRole('combobox', { name: /^Reason/ }).selectOption('damaged')
  await page.getByRole('button', { name: 'Save correction' }).click()
  await page.getByRole('tab', { name: 'Adjustments' }).click()
  await page.getByRole('button', { name: 'Bearing - NSK - 6204' }).click()
  await expect(page.getByRole('cell', { name: 'Adjustment: Damaged' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to items' }).click()
  await page.getByRole('button', { name: 'Void AD-000001' }).click()
  await page.getByLabel('Reason', { exact: true }).fill('found it')
  await page.getByRole('button', { name: 'Void this adjustment' }).click()
  await expect(page.getByRole('cell', { name: 'Voided: found it' })).toBeVisible()
  await page.screenshot({ path: 'test-results/adjustments.png' })

  // Only the earlier sale still counts: the counter sale came back in full
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByTestId('Profit after expenses')).toContainText('Rs. 100')
  await app.close()
})

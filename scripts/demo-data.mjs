// Demo data for testing the app. It never touches your real data.
//   node scripts/demo-data.mjs           create the demo data once, then open the app on it
//   node scripts/demo-data.mjs --reset   delete the demo data and create it again
import { _electron } from '@playwright/test'
import electron from 'electron'
import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))

const ROOT = join(homedir(), 'AutoPartsKhata-Demo')
const DATA = join(ROOT, 'data')
const MARKER = join(ROOT, 'ready.txt')
const PASSWORD = 'demo123'

// The demo folder is the only place this script writes to
const env = { ...process.env, APK_USER_DATA: DATA }
delete env.ELECTRON_RUN_AS_NODE
delete env.ELECTRON_RENDERER_URL

/** Rupees to paisa. */
const rs = (rupees) => Math.round(rupees) * 100
/** A date in Pakistan, some days before today. */
const day = (back) => new Date(Date.now() + 5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10)

// 10 item names, 24 companies, 12 codes each = 120 items. Codes and prices are made up.
const CARS = [['MEH', 'Mehran'], ['ALT', 'Alto'], ['CUL', 'Cultus'], ['WGR', 'WagonR'], ['SWF', 'Swift'], ['BOL', 'Bolan'],
  ['COR', 'Corolla'], ['VTZ', 'Vitz'], ['HLX', 'Hilux'], ['CTY', 'City'], ['CIV', 'Civic'], ['BRV', 'BR-V']]
const byCar = (prefix) => CARS.map(([short, car]) => [`${prefix}-${short}`, car])
const CATALOGUE = [
  { name: 'Ball Bearing', companies: ['NSK', 'NTN', 'Koyo', 'SKF'], min: 250, max: 900,
    codes: ['6000', '6001', '6002', '6201', '6202', '6203', '6204', '6205', '6301', '6302', '6303', '6304'].map((c) => [`${c}-2RS`, '']) },
  { name: 'Brake Pad', companies: ['Akebono', 'Nisshinbo', 'Toyota Genuine', 'Bosch'], min: 1200, max: 4500, codes: byCar('BP') },
  { name: 'Oil Filter', companies: ['Guard', 'Vic', 'Sakura', 'Toyota Genuine'], min: 300, max: 1200, codes: byCar('OF') },
  { name: 'Air Filter', companies: ['Guard', 'Sakura', 'Vic', 'Honda Genuine'], min: 500, max: 1800, codes: byCar('AF') },
  { name: 'Spark Plug', companies: ['NGK', 'Denso', 'Bosch'], min: 180, max: 750, codes: byCar('SP') },
  { name: 'Clutch Plate', companies: ['Exedy', 'Aisin', 'Suzuki Genuine'], min: 2500, max: 7000, codes: byCar('CP') },
  { name: 'Fan Belt', companies: ['Mitsuboshi', 'Bando', 'Gates'], min: 400, max: 1400, codes: byCar('FB') },
  { name: 'Shock Absorber', companies: ['KYB', 'Tokico', 'Aisin'], min: 3500, max: 9500, codes: byCar('SA') },
  { name: 'Head Light', companies: ['Stanley', 'Koito', 'Toyota Genuine'], min: 2500, max: 12000, codes: byCar('HL') },
  { name: 'Radiator Hose', companies: ['Toyota Genuine', 'Suzuki Genuine', 'Honda Genuine', 'Gates'], min: 350, max: 1500, codes: byCar('RH') }
]

async function seed() {
  const app = await _electron.launch({ args: ['.'], env })
  try {
    const used = await app.evaluate(({ app }) => app.getPath('userData'))
    if (resolve(used) !== resolve(DATA)) throw new Error('Stopped: the app is not using the demo folder.')
    const page = await app.firstWindow()
    await page.waitForLoadState()

    const call = async (channel, input) => {
      const reply = await page.evaluate(([c, i]) => window.api.call(c, i), [channel, input])
      if (!reply.ok) throw new Error(`${channel} failed: ${JSON.stringify(reply)}`)
      return reply.data
    }
    if ((await call('auth.status')).state !== 'setup') throw new Error('The demo folder already has data. Use --reset.')

    mkdirSync(join(ROOT, 'backups'), { recursive: true })
    await call('setup.complete', { password: PASSWORD, settings: {
      businessName: 'Hamza Autos DEMO', businessAddress: 'Orient Plaza Hyderabad', businessPhone: '03003241123',
      billFooter: 'Powered by R&R Digital Solutions', goLiveDate: day(90), backupFolder: join(ROOT, 'backups'), backupFolder2: ''
    } })

    console.log('Adding 120 items...')
    const made = {}
    const master = async (kind, name) => (made[`${kind}:${name}`] ??= (await call('masters.create', { kind, name })).id)
    const [shop, store, godown] = [await master('warehouses', 'Shop'), await master('warehouses', 'Store'), await master('warehouses', 'Godown')]
    const items = []
    for (const group of CATALOGUE) {
      const nameId = await master('item_names', group.name)
      for (const [i, [code, description]] of group.codes.entries()) {
        const n = items.length
        const cost = Math.round((group.min + ((i * 5) % 12) / 11 * (group.max - group.min)) / 10) * 10
        // Some items are out of stock and some are low, so those screens can be tested
        const qty = n % 15 === 14 ? 0 : n % 11 === 10 ? 2 : 10 + ((n * 7) % 21)
        const { id } = await call('items.create', {
          nameId, companyId: await master('companies', group.companies[i % group.companies.length]), code, description,
          warehouseIds: n % 3 === 0 ? [shop, store] : n % 7 === 0 ? [godown] : [shop],
          reorderLevel: 5, openingQty: qty, openingUnitCostPaisa: qty ? rs(cost) : 0
        })
        items.push({ id, qty, cost, price: Math.round(cost * 1.25 / 10) * 10 })
      }
    }

    console.log('Adding suppliers, customers, sales, payments and expenses...')
    const party = async (type, name, n, opening = 0) =>
      (await call(`${type}s.create`, { name, phone: `0300-00000${n}`, openingBalancePaisa: rs(opening) })).id
    const suppliers = []
    for (const [i, name] of ['Karachi Auto Traders', 'Lahore Spare House', 'Hyderabad Bearing Center', 'Sindh Filters Agency', 'Rehman Brothers'].entries())
      suppliers.push(await party('supplier', name, 11 + i, [25000, 0, 12000, 0, 40000][i]))
    const customers = []
    for (const [i, name] of ['Ali Workshop', 'Ahmed Motors', 'Bilal Garage', 'Usman Rickshaw Works', 'Faisal Car Care', 'Imran Mechanic'].entries())
      customers.push(await party('customer', name, 21 + i, [3000, 0, 7500, 0, 0, 1200][i]))
    await party('customer', 'Sajid Autos', 27, -2000) // we hold his advance
    const old = await party('customer', 'Naveed Motors', 28) // shows under "Inactive, balance due"

    // Each sale takes the next well-stocked item, so nothing runs out
    const stocked = items.filter((item) => item.qty >= 10)
    let next = 0
    const pick = () => stocked[next++ % stocked.length]

    const entry = (type, partyId, back, qty, item = pick()) => call('khata.add', {
      type, partyId, itemId: item.id, qty, pricePaisa: rs(type === 'customer' ? item.price : item.cost),
      businessDate: day(back), allowDuplicate: true
    })
    const pay = (partyType, partyId, amount, back) => call('payments.create', {
      direction: partyType === 'customer' ? 'in' : 'out', partyType, partyId, amountPaisa: rs(amount),
      method: 'cash', businessDate: day(back)
    })
    const counter = async (back, qty, discount = 0) => {
      const item = pick()
      const { id } = await call('sales.create', {
        customerId: 1, businessDate: day(back), lines: [{ itemId: item.id, qty, unitPricePaisa: rs(item.price) }],
        discountPaisa: rs(discount), receivedPaisa: rs(qty * item.price - discount), method: 'cash'
      })
      return id
    }
    const categories = await call('expenseCategories.list')
    const expense = (name, amount, back) => call('expenses.create', {
      categoryId: categories.find((c) => c.name === name).id, amountPaisa: rs(amount), method: 'cash', businessDate: day(back)
    })
    const bill = async (type, partyId) => {
      const rows = await call('khata.unbilled', { type, partyId })
      await call('partyBills.generate', { type, partyId, entryIds: rows.entries.map((e) => e.id),
        returnIds: rows.returns.map((r) => r.id), paymentIds: rows.payments.map((p) => p.id) })
    }

    // Oldest first, as the shop would have typed them
    await entry('customer', old, 45, 3)
    await expense('Rent', 15000, 20)
    for (const [i, id] of suppliers.entries()) {
      await entry('supplier', id, 20 - i, 10)
      await entry('supplier', id, 20 - i, 5)
    }
    for (const id of customers) await entry('customer', id, 15, 2)
    await expense('Electricity', 4500, 10)
    for (const id of suppliers.slice(0, 3)) await entry('supplier', id, 10, 8)
    for (const id of customers) await entry('customer', id, 7, 1)
    for (const id of customers.slice(0, 3)) await pay('customer', id, 1000, 6)
    for (const back of [6, 5, 4, 3, 2]) await counter(back, 2)
    await pay('supplier', suppliers[0], 10000, 5)
    await pay('supplier', suppliers[2], 5000, 5)

    await bill('customer', customers[0])
    await bill('supplier', suppliers[0])

    for (const id of suppliers.slice(0, 2)) await entry('supplier', id, 0, 6)
    for (const id of customers.slice(0, 4)) await entry('customer', id, 0, 2)
    await pay('customer', customers[1], 500, 0)
    await counter(0, 1)
    await counter(0, 3, 100)
    const returned = await counter(0, 2)

    // One counter sale return (cash back) and one khata return (off the balance)
    const sale = await call('sales.get', { id: returned })
    await call('saleReturns.create', { saleId: returned, businessDate: day(0), lines: [{ saleLineId: sale.lines[0].id, qty: 1 }], refundCash: true })
    const khata = (await call('khata.unbilled', { type: 'customer', partyId: customers[2] })).entries.find((e) => e.qty >= 2)
    await call('saleReturns.create', { saleId: khata.id, businessDate: day(0), lines: [{ saleLineId: khata.lineId, qty: 1 }] })

    await call('adjustments.create', { itemId: pick().id, qtyDelta: -1, reason: 'damaged', businessDate: day(0) })
    await expense('Transport', 300, 0)
    await expense('Miscellaneous', 150, 0)

    const list = await call('items.list', { text: '', warehouseIds: [], stock: 'all' })
    const dashboard = await call('dashboard.get')
    console.log(`Items in the app: ${list.length}`)
    console.log('Dashboard (in paisa):', dashboard)
  } finally {
    await app.close()
  }
}

console.log('Building the app...')
execSync('npm run build', { stdio: 'inherit' })

if (process.argv.includes('--reset') || !existsSync(MARKER)) {
  // Only ever the demo folder. Close the demo app first, or Windows will not delete it.
  rmSync(ROOT, { recursive: true, force: true })
  await seed()
  writeFileSync(MARKER, 'Demo data was created by scripts/demo-data.mjs\n')
  console.log(`Demo data created in ${ROOT}`)
}

if (!process.argv.includes('--no-open')) {
  console.log(`Opening the demo app. Password: ${PASSWORD}`)
  spawn(electron, ['.'], { env, stdio: 'inherit' })
}

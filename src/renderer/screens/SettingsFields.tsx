import { useState } from 'react'
import { formatMoney, parseMoney } from '../../shared/money'
import type { Settings } from '../../shared/ipc'
import { Button, Field, call, useToast } from '../ui'

export const DEFAULTS = {
  businessName: 'Hamza Autos', businessAddress: 'Orient Plaza Hyderabad', businessPhone: '03003241123',
  billFooter: 'Powered by R&R Digital Solutions'
}
const METHODS = [['cash', 'Cash'], ['bank', 'Bank'], ['wallet', 'Wallet']] as const

/** Form state with money kept as typed text until it is saved. */
export function useSettingsForm(initial: Settings) {
  const [value, setValue] = useState(initial)
  const [cash, setCash] = useState({
    cash: formatMoney(initial.openingCash.cash), bank: formatMoney(initial.openingCash.bank), wallet: formatMoney(initial.openingCash.wallet)
  })
  const result = (): Settings => {
    const read = (text: string) => {
      const paisa = parseMoney(text || '0')
      if (paisa === null) throw new Error(`“${text}” is not an amount. Type numbers only.`)
      return paisa
    }
    return { ...value, openingCash: { cash: read(cash.cash), bank: read(cash.bank), wallet: read(cash.wallet) } }
  }
  return { value, setValue, cash, setCash, result }
}

export function SettingsFields({ form }: { form: ReturnType<typeof useSettingsForm> }) {
  const { value, setValue, cash, setCash } = form
  const toast = useToast()
  const set = (key: keyof Settings) => (e: { target: { value: string } }) => setValue((v) => ({ ...v, [key]: e.target.value }))
  const browse = async (key: 'backupFolder' | 'backupFolder2') => {
    try {
      const folder = await call('dialog.folder')
      if (folder) setValue((v) => ({ ...v, [key]: folder }))
    } catch (e) {
      toast((e as Error).message, true)
    }
  }
  const folder = (key: 'backupFolder' | 'backupFolder2', label: string) => (
    <div className="flex items-end gap-2">
      <div className="grow"><Field label={label} value={value[key]} onChange={set(key)} /></div>
      <Button plain onClick={() => void browse(key)}>Browse</Button>
    </div>
  )
  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Shop details printed on bills</legend>
        <Field label="Shop name" value={value.businessName} onChange={set('businessName')} />
        <Field label="Address" value={value.businessAddress} onChange={set('businessAddress')} />
        <Field label="Phone" value={value.businessPhone} onChange={set('businessPhone')} />
        <Field label="Bill footer" value={value.billFooter} onChange={set('billFooter')} />
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Money on the first day (Rs.)</legend>
        <Field label="First day of use" type="date" value={value.goLiveDate} onChange={set('goLiveDate')} />
        <div className="grid grid-cols-3 gap-3">
          {METHODS.map(([key, label]) => (
            <Field key={key} label={label} inputMode="decimal" value={cash[key]} onChange={(e) => setCash((c) => ({ ...c, [key]: e.target.value }))} />
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Backup folders</legend>
        {folder('backupFolder', 'First folder (for example OneDrive)')}
        {folder('backupFolder2', 'Second folder (for example USB drive), optional')}
      </fieldset>
    </div>
  )
}

import { useState } from 'react'
import type { Settings } from '../../shared/ipc'
import { Button, Field, call, useToast } from '../ui'

export const DEFAULTS = {
  businessName: 'Hamza Autos', businessAddress: 'Orient Plaza Hyderabad', businessPhone: '03003241123',
  billFooter: 'Powered by R&R Digital Solutions'
}

export function useSettingsForm(initial: Settings) {
  const [value, setValue] = useState(initial)
  return { value, setValue, result: (): Settings => value }
}

export function SettingsFields({ form }: { form: ReturnType<typeof useSettingsForm> }) {
  const { value, setValue } = form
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
        <legend className="mb-2 text-lg font-semibold">Start of use</legend>
        <Field label="First day of use" type="date" value={value.goLiveDate} onChange={set('goLiveDate')} />
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Backup folders</legend>
        {folder('backupFolder', 'First folder (for example OneDrive)')}
        {folder('backupFolder2', 'Second folder (for example USB drive), optional')}
      </fieldset>
    </div>
  )
}

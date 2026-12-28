import { useEffect, useState, type FormEvent } from 'react'
import type { Settings } from '../../shared/ipc'
import { Button, Field, RecoveryCode, call, useAction, useToast } from '../ui'
import { Restore } from './Restore'
import { SettingsFields, useSettingsForm } from './SettingsFields'
import { PANEL } from './purchases/common'

function Details({ initial, onSaved }: { initial: Settings; onSaved: () => void }) {
  const form = useSettingsForm(initial)
  const [saved, setSaved] = useState(initial)
  const [warning, setWarning] = useState('')
  const toast = useToast()
  const { busy, run } = useAction()
  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const next = form.result()
      // Changes which dates are accepted, so it needs a second press
      const change = next.goLiveDate !== saved.goLiveDate ? `First day of use: ${saved.goLiveDate} to ${next.goLiveDate}.` : ''
      if (change && change !== warning) return setWarning(change)
      await call('settings.save', next)
      setSaved(next)
      setWarning('')
      toast('Settings saved')
      onSaved()
    })
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <SettingsFields form={form} />
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning} Entries dated before it will be refused.</p>}
      <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save settings'}</Button>
    </form>
  )
}

function Password() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [code, setCode] = useState<string>()
  const { busy, run } = useAction()
  const change = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (next !== again) throw new Error('The two new passwords are not the same.')
      await call('auth.changePassword', { current, next })
      setCurrent(''); setNext(''); setAgain('')
    }, 'Password changed')
  }
  if (code) return <RecoveryCode code={code} onDone={() => setCode(undefined)} />
  return (
    <form onSubmit={change} className="space-y-3">
      <h2 className="text-lg font-semibold">Password</h2>
      <Field label="Current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Field label="New password" type="password" value={next} onChange={(e) => setNext(e.target.value)} />
      <Field label="New password again" type="password" value={again} onChange={(e) => setAgain(e.target.value)} />
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>Change password</Button>
        <Button plain onClick={() => void run(async () => setCode((await call('auth.newRecoveryCode', { password: current })).recoveryCode))}>
          New recovery code (needs current password)
        </Button>
      </div>
    </form>
  )
}

export function SettingsScreen({ onChanged }: { onChanged: () => void }) {
  const [settings, setSettings] = useState<Settings>()
  const [backups, setBackups] = useState(0)
  const toast = useToast()
  const { busy, run } = useAction()

  useEffect(() => {
    call('settings.get').then(setSettings, (e: Error) => toast(e.message, true))
  }, [])

  const backup = () => run(async () => {
    const { warning } = await call('backup.now')
    setBackups((n) => n + 1)
    onChanged()
    toast(warning || 'Backup saved', warning !== '')
  })

  if (!settings) return null
  return (
    <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-2">
      <div className={PANEL}>
        <Details initial={settings} onSaved={() => { setBackups((n) => n + 1); onChanged() }} />
      </div>
      <div className="space-y-4">
      <section className={`${PANEL} space-y-3`}>
        <h2 className="text-lg font-semibold">Backups</h2>
        <p>A backup is made once a day and when you close the app.</p>
        <Button disabled={busy} onClick={() => void backup()}>Back up now</Button>
        <Restore refresh={backups} onRestored={onChanged} />
      </section>
      <div className={PANEL}>
        <Password />
      </div>
      </div>
    </div>
  )
}

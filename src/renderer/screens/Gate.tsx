import { useState, type FormEvent, type ReactNode } from 'react'
import { businessDate } from '../../shared/time'
import { Button, Field, RecoveryCode, call, useAction } from '../ui'
import { Restore } from './Restore'
import { DEFAULTS, SettingsFields, useSettingsForm } from './SettingsFields'

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full justify-center overflow-auto bg-cover p-6">
      <main className="my-auto h-fit w-full max-w-xl rounded-lg bg-paper p-8">{children}</main>
    </div>
  )
}

function match(password: string, again: string) {
  if (password !== again) throw new Error('The two passwords are not the same.')
}

export function Setup({ onDone }: { onDone: () => void }) {
  const form = useSettingsForm({ ...DEFAULTS, goLiveDate: businessDate(), openingCash: { cash: 0, bank: 0, wallet: 0 }, backupFolder: '', backupFolder2: '' })
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [code, setCode] = useState<string>()
  const [restoring, setRestoring] = useState(false)
  const [folder, setFolder] = useState('')
  const { busy, run } = useAction()

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      match(password, again)
      setCode((await call('setup.complete', { settings: form.result(), password })).recoveryCode)
    })
  }

  if (code) return <Page><RecoveryCode code={code} onDone={onDone} /></Page>
  if (restoring) return (
    <Page>
      <h1 className="mb-4 text-2xl font-semibold">Restore a backup</h1>
      <div className="mb-3 flex items-end gap-2">
        <div className="grow"><Field label="Backup folder" value={folder} onChange={(e) => setFolder(e.target.value)} /></div>
        <Button plain onClick={() => void run(async () => setFolder((await call('dialog.folder')) ?? folder))}>Browse</Button>
      </div>
      {folder && <Restore folder={folder} onRestored={onDone} />}
      <p className="mt-4"><button className="underline" onClick={() => setRestoring(false)}>Back to new setup</button></p>
    </Page>
  )
  return (
    <Page>
      <h1 className="text-2xl font-semibold">Set up Auto Parts Khata</h1>
      <p className="mb-6">Already have a backup? <button className="underline" onClick={() => setRestoring(true)}>Restore it instead</button></p>
      <form onSubmit={save} className="space-y-6">
        <SettingsFields form={form} />
        <fieldset className="space-y-3">
          <legend className="mb-2 text-lg font-semibold">Password to open the app</legend>
          <Field label="Password (at least 6 characters)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field label="Type it again" type="password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </fieldset>
        <Button type="submit" disabled={busy}>Finish setup</Button>
      </form>
    </Page>
  )
}

export function Lock({ shopName, onDone }: { shopName: string; onDone: () => void }) {
  const [forgot, setForgot] = useState(false)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [entered, setEntered] = useState('')
  const [code, setCode] = useState<string>()
  const { busy, run } = useAction()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!forgot) {
        await call('auth.unlock', { password })
        onDone()
      } else {
        match(password, again)
        setCode((await call('auth.recover', { code: entered, next: password })).recoveryCode)
      }
    })
  }

  if (code) return <Page><RecoveryCode code={code} onDone={onDone} /></Page>
  return (
    <Page>
      <h1 className="mb-6 text-3xl font-semibold">{shopName}</h1>
      <form onSubmit={submit} className="space-y-4">
        {forgot && <Field label="Recovery code" value={entered} onChange={(e) => setEntered(e.target.value)} autoFocus />}
        <Field label={forgot ? 'New password' : 'Password'} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!forgot} />
        {forgot && <Field label="Type it again" type="password" value={again} onChange={(e) => setAgain(e.target.value)} />}
        <Button type="submit" disabled={busy}>{forgot ? 'Reset password' : 'Open'}</Button>
      </form>
      <p className="mt-4">
        <button className="underline" onClick={() => { setForgot(!forgot); setPassword(''); setAgain('') }}>
          {forgot ? 'Back to password' : 'Forgot password?'}
        </button>
      </p>
    </Page>
  )
}

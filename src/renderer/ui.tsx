import { Component, createContext, useContext, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { Channel } from '../shared/channels'
import type { Api, Outputs, inputs } from '../shared/ipc'
import type { z } from 'zod'

declare global { interface Window { api: Api } }

export async function call<C extends Channel>(channel: C, input?: z.input<(typeof inputs)[C]>): Promise<Outputs[C]> {
  const reply = await window.api.call(channel, input)
  if (reply.ok) return reply.data
  throw new Error(FRIENDLY[reply.code] ?? reply.message)
}

const FRIENDLY: Record<string, string> = {
  WRONG_PASSWORD: 'That password is not correct.',
  WRONG_RECOVERY_CODE: 'That recovery code is not correct.',
  ITEM_DUPLICATE: 'An item with this name, company and code already exists. Check the archived items too.',
  NAME_DUPLICATE: 'That name already exists. Check the archived ones too.',
  ITEM_HAS_STOCK: 'This item still has stock, so it cannot be archived.',
  ITEM_IN_USE: 'This item has stock history, so it cannot be deleted. Archive it when its stock is zero.',
  PAID_TOO_MUCH: 'The amount paid is more than the purchase total.',
  WALK_IN_MUST_PAY: 'A walk-in customer must pay the full bill.',
  WALK_IN_FIXED: 'The Walk-in Customer is built in and cannot be changed.',
  SALE_HAS_RETURNS: 'This sale has returns. Void the returns first.',
  DISCOUNT_TOO_LARGE: 'The discount is more than the bill.',
  UNIT_COST_REQUIRED: 'Enter the cost per piece.',
  PARTY_HAS_BALANCE: 'There is still a balance on this khata, so it cannot be archived.',
  PURCHASE_HAS_RETURNS: 'This purchase has returns. Void the returns first.',
  RETURN_TOO_MANY: 'You cannot return more pieces than are left on the bill.',
  ALREADY_VOIDED: 'This entry is already voided.',
  NOT_ALLOWED: 'The app is locked. Close it and open it again.',
  BACKUP_INVALID: 'This file is not a usable backup. Choose another one.',
  BACKUP_FOLDER_BAD: 'Choose backup folders that exist, are different from each other and are outside the app’s own data folder.'
}

const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function Toasts({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; bad: boolean; id: number }>()
  const show = (text: string, bad = false) => {
    const id = Date.now()
    setToast({ text, bad, id })
    if (!bad) setTimeout(() => setToast((t) => (t?.id === id ? undefined : t)), 4000)
  }
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div role={toast.bad ? 'alert' : 'status'} className={`fixed right-4 bottom-4 flex max-w-md gap-4 rounded px-4 py-3 text-white ${toast.bad ? 'bg-cover-deep' : 'bg-action'}`}>
          <span>{toast.text}</span>
          <button onClick={() => setToast(undefined)} className="underline">Close</button>
        </div>
      )}
    </ToastContext.Provider>
  )
}

/** Runs an action once at a time and shows any failure. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  // A ref, so that a quick second key press cannot save the same entry twice
  const lock = useRef(false)
  const run = async (action: () => Promise<unknown>, done?: string) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await action()
      if (done) toast(done)
    } catch (e) {
      toast((e as Error).message, true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, run }
}

export function Field({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      <input {...props} className="w-full rounded border border-rule bg-white px-3 py-2" />
    </label>
  )
}

export function Button({ plain, ...props }: { plain?: boolean } & ComponentProps<'button'>) {
  const look = plain ? 'border border-rule bg-white' : 'bg-action text-white'
  return <button type="button" {...props} className={`rounded px-4 py-2 font-semibold disabled:opacity-50 ${look}`} />
}

export function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const [written, setWritten] = useState(false)
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Write down your recovery code</h2>
      <p>It resets the password if you forget it. It is shown only this once. Keep the paper away from the laptop.</p>
      <p data-testid="recovery-code" className="rounded border-2 border-dashed border-cover p-4 text-center text-3xl font-semibold tracking-wider select-all">{code}</p>
      <label className="flex gap-2"><input type="checkbox" checked={written} onChange={(e) => setWritten(e.target.checked)} /> I have written it down</label>
      <Button disabled={!written} onClick={onDone}>Continue</Button>
    </div>
  )
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="p-8">
        <p className="mb-4">This screen stopped working. Saved data is safe.</p>
        <Button onClick={() => this.setState({ failed: false })}>Try again</Button>
      </div>
    )
  }
}

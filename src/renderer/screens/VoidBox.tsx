import { useState, type ReactNode } from 'react'
import { Button, Field, useAction } from '../ui'

/** The same steps for every void: what happens, a reason, then confirm. */
export function VoidBox({ children, action, done, onVoid, onCancel }: {
  children: ReactNode; action: string; done: string; onVoid: (reason: string) => Promise<unknown>; onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const { busy, run } = useAction()
  return (
    <div className="max-w-xl space-y-3 rounded border border-cover p-4">
      {children}
      <Field label="Reason" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void run(async () => {
          if (!reason.trim()) throw new Error('Write the reason.')
          await onVoid(reason)
        }, done)}>{action}</Button>
        <Button plain onClick={onCancel}>Keep it</Button>
      </div>
    </div>
  )
}

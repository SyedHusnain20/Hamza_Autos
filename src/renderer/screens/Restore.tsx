import { useEffect, useState } from 'react'
import type { BackupFile } from '../../shared/ipc'
import { Button, call, useAction } from '../ui'

/** Lists backups and restores one after an explicit confirmation. */
export function Restore({ folder, refresh = 0, onRestored }: { folder?: string; refresh?: number; onRestored: () => void }) {
  const [files, setFiles] = useState<BackupFile[]>([])
  const [chosen, setChosen] = useState<string>()
  const { busy, run } = useAction()

  useEffect(() => {
    call('backup.list', folder ? { folder } : {}).then(setFiles, () => setFiles([]))
  }, [folder, refresh])

  const browse = () => run(async () => {
    const path = await call('dialog.backupFile')
    if (path) setChosen(path)
  })
  const restore = (path: string) => run(async () => {
    await call('backup.restore', { path })
    onRestored()
  })

  return (
    <div className="space-y-3">
      {files.length === 0 && <p>No backups found here yet.</p>}
      <ul className="max-h-56 overflow-auto">
        {files.map((f) => (
          <li key={f.path} className="flex items-center justify-between gap-3 border-b border-rule py-2">
            <span>{f.name.slice(6, 16)}{f.name[16] === '_' && ` ${f.name.slice(17, 19)}:${f.name.slice(19, 21)}`} <span className="text-sm">in {f.folder}</span></span>
            <Button plain onClick={() => setChosen(f.path)}>Restore</Button>
          </li>
        ))}
      </ul>
      <Button plain onClick={() => void browse()}>Choose a backup file</Button>
      {chosen && (
        <div role="alertdialog" className="rounded border-2 border-cover p-4">
          <p className="mb-3">Replace all current data with <strong className="break-all">{chosen}</strong>? A safety copy of the current data is kept. You will need the password that was in use when this backup was made.</p>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => void restore(chosen)}>Replace data</Button>
            <Button plain onClick={() => setChosen(undefined)}>Keep current data</Button>
          </div>
        </div>
      )}
    </div>
  )
}

import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Status } from '../shared/ipc'
import './index.css'
import { Lock, Setup } from './screens/Gate'
import { Shell } from './screens/Shell'
import { ErrorBoundary, Toasts, call } from './ui'

function App() {
  const [status, setStatus] = useState<Status>()
  const refresh = useCallback(() => { void call('auth.status').then(setStatus) }, [])
  useEffect(() => {
    refresh()
    // Picks up the daily backup result while the app stays open
    const timer = setInterval(refresh, 60_000)
    return () => clearInterval(timer)
  }, [refresh])

  if (!status) return null
  if (status.state === 'setup') return <Setup onDone={refresh} />
  if (status.state === 'locked') return <Lock shopName={status.shopName} onDone={refresh} />
  return <Shell status={status} onChanged={refresh} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><Toasts><App /></Toasts></ErrorBoundary></StrictMode>
)

import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Api } from '../shared/ipc'
import './index.css'

declare global { interface Window { api: Api } }

function App() {
  const [status, setStatus] = useState('Checking database…')
  useEffect(() => {
    window.api.ping().then(
      (r) => setStatus(`SQLite ${r.sqlite} ready (${r.journalMode})`),
      () => setStatus('Database error'))
  }, [])
  return <main className="p-8"><h1 className="text-2xl font-semibold">Auto Parts Khata</h1><p>{status}</p></main>
}
createRoot(document.getElementById('root')!).render(<App />)

import { useState } from 'react'
import { CallError } from '../../ui'

/**
 * Saving that may need a "yes" first: local doubts (date, zero cost), then the engine's duplicate check.
 * The question belongs to the values it was asked about, so changing any of them asks again.
 */
export function useAsk() {
  const [asked, setAsked] = useState<{ key: string; text: string; duplicate: boolean }>()
  return {
    question: (key: string) => (asked?.key === key ? asked.text : ''),
    clear: () => setAsked(undefined),
    async attempt(key: string, doubts: (string | false)[], save: (allowDuplicate: boolean) => Promise<void>) {
      const again = asked?.key === key
      const text = doubts.filter(Boolean).join(' ')
      if (!again && text) return setAsked({ key, text, duplicate: false })
      try {
        await save(again && asked.duplicate)
        setAsked(undefined)
      } catch (e) {
        if (!(e instanceof CallError) || e.code !== 'DUPLICATE_ENTRY') throw e
        setAsked({ key, text: e.message, duplicate: true })
      }
    }
  }
}

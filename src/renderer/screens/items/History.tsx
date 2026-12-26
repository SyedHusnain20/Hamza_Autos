import { useEffect, useState } from 'react'
import { ADJUSTMENT_REASONS, type ItemMovement, type ItemRow } from '../../../shared/items'
import { formatMoney } from '../../../shared/money'
import type { MovementType } from '../../../shared/movements'
import { Button, call, useToast } from '../../ui'

const LABEL: Record<MovementType, string> = {
  opening: 'Opening stock', purchase: 'Purchase', purchase_void: 'Purchase voided', purchase_return: 'Returned to supplier',
  purchase_return_void: 'Supplier return voided', sale: 'Sale', sale_void: 'Sale voided', sale_return: 'Returned by customer',
  sale_return_void: 'Customer return voided', adjustment: 'Adjustment', adjustment_void: 'Adjustment voided'
}

export function History({ item, onClose }: { item: Pick<ItemRow, 'id' | 'name' | 'company' | 'code'>; onClose: () => void }) {
  const [rows, setRows] = useState<ItemMovement[]>()
  const toast = useToast()
  useEffect(() => { call('items.movements', { id: item.id }).then(setRows, (e: Error) => toast(e.message, true)) }, [item.id])
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">History: {item.name} - {item.company} - {item.code}</h2>
        <Button plain onClick={onClose}>Back to items</Button>
      </div>
      {rows?.length === 0 && <p>No stock has moved yet.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            {['Date', 'Entry', 'Number', 'Qty', 'Value', 'Qty after', 'Value after'].map((h) => <th key={h} className="py-2">{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-b border-rule">
                <td className="py-1.5">{m.date}</td><td>{LABEL[m.type]}{m.reason && `: ${ADJUSTMENT_REASONS[m.reason]}`}</td><td>{m.docNo}</td>
                <td>{m.qty > 0 ? `+${m.qty}` : m.qty}</td><td>{formatMoney(m.valuePaisa)}</td>
                <td>{m.qtyAfter}</td><td>{formatMoney(m.valueAfterPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

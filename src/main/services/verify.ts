import type { Database } from 'better-sqlite3'
import { all } from './db'

/** Integrity checks from section 4.9. An empty list means the data is consistent. */
const CHECKS: [string, string][] = [
  ['Item quantity or value differs from its movements', `SELECT i.id FROM items i LEFT JOIN stock_movements m ON m.item_id = i.id
    GROUP BY i.id HAVING i.qty_on_hand <> coalesce(sum(m.qty_delta),0) OR i.stock_value_paisa <> coalesce(sum(m.value_delta_paisa),0)`],
  ['Negative stock, or value left with no stock', `SELECT id FROM items WHERE qty_on_hand < 0 OR stock_value_paisa < 0
    OR (qty_on_hand = 0 AND stock_value_paisa <> 0)`],
  ['Sale differs from its lines', `SELECT s.id FROM sales s JOIN sale_lines l ON l.sale_id = s.id GROUP BY s.id
    HAVING s.subtotal_paisa <> sum(l.line_total_paisa) OR s.cogs_paisa <> sum(l.cogs_paisa)`],
  ['Purchase differs from its lines', `SELECT p.id FROM purchases p JOIN purchase_lines l ON l.purchase_id = p.id GROUP BY p.id
    HAVING p.total_paisa <> sum(l.line_total_paisa)`],
  ['Returned quantity differs from returns', `SELECT l.id FROM sale_lines l LEFT JOIN
    (SELECT x.sale_line_id, sum(x.qty) q, sum(x.cogs_paisa) c FROM sale_return_lines x
     JOIN sale_returns r ON r.id = x.sale_return_id AND r.status = 'posted' GROUP BY x.sale_line_id) t ON t.sale_line_id = l.id
    WHERE l.returned_qty <> coalesce(t.q,0) OR l.returned_cogs_paisa <> coalesce(t.c,0) OR l.returned_qty > l.qty`],
  ['Purchase returned quantity differs from returns', `SELECT l.id FROM purchase_lines l LEFT JOIN
    (SELECT x.purchase_line_id, sum(x.qty) q FROM purchase_return_lines x JOIN purchase_returns r
     ON r.id = x.purchase_return_id AND r.status = 'posted' GROUP BY x.purchase_line_id) t ON t.purchase_line_id = l.id
    WHERE l.returned_qty <> coalesce(t.q,0) OR l.returned_qty > l.qty`],
  ['Walk-in Customer has a balance', `SELECT c.id FROM customers c WHERE c.is_walk_in = 1 AND
    (SELECT coalesce(sum(total_paisa),0) FROM sales WHERE customer_id = c.id AND status = 'posted')
    - (SELECT coalesce(sum(r.total_paisa),0) FROM sale_returns r JOIN sales s ON s.id = r.sale_id WHERE s.customer_id = c.id AND r.status = 'posted')
    <> (SELECT coalesce(sum(CASE direction WHEN 'in' THEN amount_paisa ELSE -amount_paisa END),0) FROM payments WHERE customer_id = c.id AND status = 'posted')`],
  ['A walk-in record is on a khata list', `SELECT s.id FROM sales s JOIN customers c ON c.id = s.customer_id WHERE c.is_walk_in = 1
    AND (s.on_khata = 1 OR s.customer_bill_id IS NOT NULL)
    UNION ALL SELECT r.id FROM sale_returns r JOIN sales s ON s.id = r.sale_id JOIN customers c ON c.id = s.customer_id
      WHERE c.is_walk_in = 1 AND (r.on_khata = 1 OR r.customer_bill_id IS NOT NULL)
    UNION ALL SELECT p.id FROM payments p JOIN customers c ON c.id = p.customer_id WHERE c.is_walk_in = 1
      AND (p.on_khata = 1 OR p.customer_bill_id IS NOT NULL)`],
  ...billChecks('customer'),
  ...billChecks('supplier')
]

function billChecks(type: 'customer' | 'supplier'): [string, string][] {
  const [entries, returns, key] = type === 'customer' ? ['sales', 'sale_returns', 'sale_id'] : ['purchases', 'purchase_returns', 'purchase_id']
  // Every row that names a bill, with the party it belongs to
  const rows = `SELECT x.id, x.${type}_bill_id bill, x.${type}_id party, x.on_khata, x.status, x.total_paisa entry, 0 net, 0 paid, 0 back
      FROM ${entries} x
    UNION ALL SELECT r.id, r.${type}_bill_id, e.${type}_id, r.on_khata, r.status, 0, r.total_paisa, 0, 0
      FROM ${returns} r JOIN ${entries} e ON e.id = r.${key}
    UNION ALL SELECT p.id, p.${type}_bill_id, p.${type}_id, p.on_khata, p.status, 0,
      ${type === 'customer' ? 'CASE WHEN p.sale_return_id IS NOT NULL THEN -p.amount_paisa ELSE 0 END' : '0'},
      CASE WHEN p.sale_return_id IS NULL AND p.direction = '${type === 'customer' ? 'in' : 'out'}' THEN p.amount_paisa ELSE 0 END,
      CASE WHEN p.sale_return_id IS NULL AND p.direction = '${type === 'customer' ? 'out' : 'in'}' THEN p.amount_paisa ELSE 0 END
      FROM payments p`
  return [
    [`A row is on a ${type} bill it does not belong to`, `SELECT t.id FROM (${rows}) t LEFT JOIN ${type}_bills b ON b.id = t.bill
      WHERE t.bill IS NOT NULL AND (b.id IS NULL OR b.status <> 'posted' OR b.${type}_id <> t.party OR t.on_khata <> 1 OR t.status <> 'posted')`],
    [`A ${type} bill differs from its rows`, `SELECT b.id FROM ${type}_bills b LEFT JOIN (${rows}) t ON t.bill = b.id
      WHERE b.status = 'posted' GROUP BY b.id HAVING b.subtotal_paisa <> coalesce(sum(t.entry), 0)
        OR b.returns_paisa <> coalesce(sum(t.net), 0) OR b.paid_paisa <> coalesce(sum(t.paid), 0)
        OR b.advance_back_paisa <> coalesce(sum(t.back), 0)`],
    ...(type === 'customer' ? [['A return and its cash are not together', `SELECT p.id FROM payments p JOIN sale_returns r
      ON r.id = p.sale_return_id WHERE p.status = 'posted' AND (p.on_khata <> r.on_khata
      OR coalesce(p.customer_bill_id, 0) <> coalesce(r.customer_bill_id, 0))`] as [string, string]] : [])
  ]
}

export function verifyData(db: Database): string[] {
  return CHECKS.flatMap(([message, sql]) => all<{ id: number }>(db, sql).map((r) => `${message} (id ${r.id})`))
}

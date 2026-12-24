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
    <> (SELECT coalesce(sum(CASE direction WHEN 'in' THEN amount_paisa ELSE -amount_paisa END),0) FROM payments WHERE customer_id = c.id AND status = 'posted')`]
]

export function verifyData(db: Database): string[] {
  return CHECKS.flatMap(([message, sql]) => all<{ id: number }>(db, sql).map((r) => `${message} (id ${r.id})`))
}

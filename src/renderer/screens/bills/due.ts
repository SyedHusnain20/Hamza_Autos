import { formatMoney } from '../../../shared/money'

/** A balance as the bills word it: a minus figure is an advance. */
export const due = (paisa: number) => (paisa < 0 ? `${formatMoney(-paisa)} (advance)` : formatMoney(paisa))

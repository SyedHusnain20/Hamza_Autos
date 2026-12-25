export type PartyType = 'customer' | 'supplier'
/** The built-in customer seeded by the first migration. */
export const WALK_IN_ID = 1
export interface PartyRow { id: number; name: string; phone: string; balancePaisa: number; archived: boolean; lastDate: string }
export interface PartyDetail {
  id: number; name: string; phone: string; address: string; note: string
  openingBalancePaisa: number; balancePaisa: number; archived: boolean
}

export interface PaymentRow {
  id: number; docNo: string; date: string; direction: 'in' | 'out'; partyType: PartyType; party: string
  amountPaisa: number; method: 'cash' | 'bank' | 'wallet'; note: string; voided: number; bill: string | null; ofReturn: number; walkIn: number
}
export const ENTRY: Record<PartyType, Record<string, string>> = {
  supplier: { PU: 'Purchase', PV: 'Paid', RC: 'Refund received', PR: 'Returned goods' },
  customer: { SL: 'Sale', RC: 'Received', PV: 'Refund paid', SR: 'Returned goods' }
}

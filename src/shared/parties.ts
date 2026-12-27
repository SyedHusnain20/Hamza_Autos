export type PartyType = 'customer' | 'supplier'
/** The built-in customer seeded by the first migration. */
export const WALK_IN_ID = 1
export interface PartyRow { id: number; name: string; phone: string; balancePaisa: number; lastDate: string }
export interface PartyDetail {
  id: number; name: string; phone: string; address: string; note: string
  openingBalancePaisa: number; balancePaisa: number
}

export interface PartyPayment {
  id: number; docNo: string; date: string; direction: 'in' | 'out'
  amountPaisa: number; method: 'cash' | 'bank' | 'wallet'; note: string
  /** The sale or purchase the money was taken or given with, if any. */
  source: string; ofReturn: boolean
  /** The bill it is on, or ''. unbilled: it waits on the profile for one. Neither: an earlier record. */
  billNo: string; unbilled: boolean
}
export const ENTRY: Record<PartyType, Record<string, string>> = {
  supplier: { PU: 'Purchase', PV: 'Paid', RC: 'Refund received', PR: 'Returned goods' },
  customer: { SL: 'Sale', RC: 'Received', PV: 'Refund paid', SR: 'Returned goods' }
}

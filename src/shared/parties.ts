export type PartyType = 'customer' | 'supplier'
/** The built-in customer seeded by the first migration. */
export const WALK_IN_ID = 1
export interface PartyRow { id: number; name: string; phone: string; balancePaisa: number; archived: boolean; lastDate: string }
export interface PartyDetail {
  id: number; name: string; phone: string; address: string; note: string
  openingBalancePaisa: number; balancePaisa: number; archived: boolean
}

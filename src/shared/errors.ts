export type ErrorCode =
  | 'NOT_FOUND' | 'ITEM_DUPLICATE' | 'NAME_DUPLICATE' | 'OUT_OF_STOCK' | 'DISCOUNT_TOO_LARGE'
  | 'WALK_IN_MUST_PAY' | 'WALK_IN_NO_PAYMENT' | 'UNIT_COST_REQUIRED' | 'RETURN_TOO_MANY'
  | 'WRONG_PASSWORD' | 'WRONG_RECOVERY_CODE' | 'NOT_ALLOWED' | 'BACKUP_INVALID' | 'BACKUP_FOLDER_BAD' | 'INVALID_INPUT'
  | 'ALREADY_VOIDED' | 'SALE_HAS_RETURNS' | 'SALE_HAS_PAYMENT'
  | 'PURCHASE_HAS_RETURNS' | 'PURCHASE_HAS_PAYMENT' | 'VOID_WOULD_GO_NEGATIVE' | 'LINK_MISMATCH'
  | 'ITEM_HAS_STOCK' | 'ITEM_IN_USE'
  | 'ARCHIVED' | 'PAID_TOO_MUCH' | 'PARTY_HAS_BALANCE'

export class DomainError extends Error {
  constructor(readonly code: ErrorCode, message: string = code) {
    super(message)
    this.name = 'DomainError'
  }
}

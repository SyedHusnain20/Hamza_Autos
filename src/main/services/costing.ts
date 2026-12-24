import { mulDivRound, safe } from '../../shared/money'

/** Cost of taking q pieces out of Q pieces worth V. Taking all of them takes all of V. */
export const costOfPieces = (v: number, onHand: number, q: number) => mulDivRound(v, q, onHand)

export const averageCost = (v: number, onHand: number) => (onHand > 0 ? mulDivRound(v, 1, onHand) : 0)

/** Cumulative proportion, so that several partial returns add up to exactly the whole. */
export function proportionalShare(whole: number, totalUnits: number, doneUnits: number, units: number, alreadyTaken: number) {
  return totalUnits === 0 ? 0 : safe(mulDivRound(whole, doneUnits + units, totalUnits) - alreadyTaken)
}

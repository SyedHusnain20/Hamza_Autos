import { z } from 'zod'
export const PING = 'system.ping'
export const pingInput = z.strictObject({})
export type PingResult = { sqlite: string; journalMode: string }
export type Api = { ping: () => Promise<PingResult> }

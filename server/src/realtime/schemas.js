import { z } from 'zod'
import { RACER_IDS } from '../config/gameRules.js'

// Room codes avoid look-alike characters (0/O, 1/I/L).
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6

export const playerTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)

export const nameSchema = z
  .string()
  .trim()
  .min(2)
  .max(16)
  .regex(/^[\p{L}\p{N} _.-]+$/u, 'Names may use letters, numbers, spaces, _ . and -')

export const racerIdSchema = z.enum(RACER_IDS)

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`))

export const handshakeSchema = z.object({
  playerToken: playerTokenSchema,
  name: nameSchema.optional().catch(undefined),
  racerId: racerIdSchema.optional().catch(undefined),
  authToken: z.string().max(2048).optional().catch(undefined),
})

export const createRoomSchema = z.object({ racerId: racerIdSchema.optional() }).strict()
export const joinRoomSchema = z.object({ code: roomCodeSchema, racerId: racerIdSchema.optional() }).strict()
export const selectCarSchema = z.object({ racerId: racerIdSchema }).strict()
export const setNameSchema = z.object({ name: nameSchema }).strict()
export const kickSchema = z.object({ playerId: z.string().min(1).max(32) }).strict()
export const findMatchSchema = z.object({ racerId: racerIdSchema.optional() }).strict()

export const inputSchema = z
  .object({
    seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    tick: z.number().int().min(0).max(1_000_000),
    dir: z.union([z.literal(-1), z.literal(1)]),
  })
  .strict()

export const pedalSchema = z
  .object({
    seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    tick: z.number().int().min(0).max(1_000_000),
    pedal: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  })
  .strict()

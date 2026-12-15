import { z } from 'zod'
import { Context, RoomId, Role } from './rooms'
import { shuffled } from './random'

export const Cohort = z.enum(['development', 'validation', 'test-a', 'test-b'])
export type Cohort = z.infer<typeof Cohort>
export const Participant = z.object({
  id: z.string(), cohort: Cohort, room: RoomId, role: Role, repeated: z.boolean(),
}).readonly()
export type Participant = z.infer<typeof Participant>
export const Pair = z.object({
  id: z.string(), cohort: Cohort, room: RoomId,
  members: z.tuple([Participant, Participant]).readonly(),
  edge: z.string(),
}).readonly()
export type Pair = z.infer<typeof Pair>

export const cohortNames: Record<Cohort, string> = {
  development: 'Development', validation: 'Validation', 'test-a': 'Test A · re-paired', 'test-b': 'Test B · new users',
}
const rooms = RoomId.options
const orders = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA']
export const testBSupport = { Q1: 1, Q2: 4, Q3: 2 } as const

export function contextOrder(seed: number, participant: Participant) {
  if (participant.cohort === 'test-a') return []
  if (participant.cohort === 'test-b') return [Context.enum.A]
  const slot = Number(participant.id.split('-').at(-1)) - 1
  const roomSlot = Math.floor(slot / 6) * 2 + slot % 2
  return shuffled(orders, seed, participant.cohort, participant.room, 'context-order', Math.floor(roomSlot / 6))
    [roomSlot % 6].split('').map(context => Context.parse(context))
}

export function isHeldOut(cohort: Cohort) {
  return cohort === 'test-a' || cohort === 'test-b'
}

export function cohortManifest(seed: number): Pair[] {
  const pair = (cohort: Cohort, index: number, ids: [string, string], room: z.infer<typeof RoomId>): Pair => {
    const roles = shuffled([0, 1] as const, seed, cohort, room, Math.floor(index / 2), 'roles')
    return {
      id: `${cohort}-${String(index + 1).padStart(2, '0')}`, cohort, room,
      members: [
        { id: ids[0], cohort, room, role: roles[index % 2], repeated: cohort === 'test-a' },
        { id: ids[1], cohort, room, role: roles[1 - index % 2], repeated: cohort === 'test-a' },
      ],
      edge: [...ids].sort().join('|'),
    }
  }
  const build = (cohort: 'development' | 'validation' | 'test-b', count: number, prefix: string) =>
    Array.from({ length: count }, (_, index) => pair(cohort, index,
      [`${prefix}-${2 * index + 1}`, `${prefix}-${2 * index + 2}`], rooms[index % 3]))
  const development = build('development', 30, 'D')
  const testA = rooms.flatMap((room, roomIndex) => {
    const sameRoom = development.filter(item => item.room === room)
    // Five new edges per room, drawn from six original edges. Each new edge crosses originals.
    const selected = sameRoom.slice(0, 5)
    const offset = shuffled([1, 2, 3, 4], seed, room, 're-pair-offset')[0]
    return selected.map((original, index) => pair('test-a', roomIndex * 5 + index,
      [original.members[0].id, selected[(index + offset) % 5].members[1].id], room))
  })
  return [...development, ...build('validation', 10, 'V'), ...testA, ...build('test-b', 20, 'B')]
}

export function counterpart(pair: Pair, person: 'A' | 'B') {
  return pair.members[person === 'A' ? 0 : 1]
}

import { z } from 'zod'
import { CandidateShape, feasible, layoutId } from './rooms'
import type { Candidate, Context, Layout, Room } from './rooms'
import type { Participant } from './cohorts'
import { shuffled } from './random'

export const Bank = z.enum(['development', 'reserved'])
export const Split = z.enum(['fit', 'held_out', 'validation', 'support'])
export const CandidateBank = z.object({
  seed: z.number().int(),
  rawCount: z.number().int(),
  development: z.array(z.string()).readonly(),
  reserved: z.array(z.string()).readonly(),
  references: z.tuple([z.string(), z.string()]).readonly(),
}).readonly()
export type CandidateBank = z.infer<typeof CandidateBank>

export function enumerate(room: Room): Candidate[] {
  const result: Candidate[] = []
  function visit(index: number, partial: Layout) {
    if (index === room.objects.length) {
      if (feasible(room, partial)) result.push({ id: layoutId(room, partial), layout: partial })
      return
    }
    for (const destination of room.destinations) {
      visit(index + 1, { ...partial, [room.objects[index].id]: destination.id })
    }
  }
  visit(0, {})
  return result
}

const enumerated = new WeakMap<Room, Candidate[]>()
const banks = new WeakMap<Room, Map<number, CandidateBank>>()
export function bankFor(room: Room, seed: number): CandidateBank {
  let cached = banks.get(room)
  if (!cached) {
    cached = new Map()
    banks.set(room, cached)
  }
  const existing = cached.get(seed)
  if (existing) return existing
  let candidates = enumerated.get(room)
  if (!candidates) {
    candidates = enumerate(room)
    enumerated.set(room, candidates)
  }
  const ordered = shuffled(candidates, seed, room.id, 'layout-bank')
  const cutoff = Math.floor(ordered.length * 0.8)
  const development = ordered.slice(0, cutoff)
  const byOccupancy = [...development].sort((a, b) =>
    new Set(Object.values(a.layout)).size - new Set(Object.values(b.layout)).size)
  if (byOccupancy.length < 2) throw new Error('The room needs at least two development layouts.')
  const most = new Set(Object.values(byOccupancy.at(-1)!.layout)).size
  const fullest = byOccupancy.find(candidate =>
    candidate.id !== byOccupancy[0].id && new Set(Object.values(candidate.layout)).size === most)!
  const bank: CandidateBank = {
    seed, rawCount: room.destinations.length ** room.objects.length,
    development: development.map(candidate => candidate.id),
    reserved: ordered.slice(cutoff).map(candidate => candidate.id),
    references: [byOccupancy[0].id, fullest.id],
  }
  cached.set(seed, bank)
  return bank
}

export function decodeCandidate(room: Room, id: string): Candidate {
  const [roomId, ...destinations] = id.split('/')
  const layout = Object.fromEntries(room.objects.map((object, index) => [object.id, destinations[index]]))
  if (roomId !== room.id || destinations.length !== room.objects.length || !feasible(room, layout)) {
    throw new Error(`Invalid candidate ${id}`)
  }
  return { id, layout }
}

export function distance(room: Room, first: Layout, second: Layout) {
  return room.objects.filter(object => first[object.id] !== second[object.id]).length
}

const Band = z.enum(['2', '3', '4–5'])
type Band = z.infer<typeof Band>
export const Q3Candidate = CandidateShape.extend({
  bank: Bank, split: Split, distance: z.number().int().min(0).max(5),
  targetBand: Band.nullable(), actualBand: z.enum(['0', '1', ...Band.options]),
  reference: z.boolean(), seed: z.number().int(), context: z.enum(['A', 'B', 'C']),
}).readonly()
export type Q3Candidate = z.infer<typeof Q3Candidate>
export const Q3Plan = z.object({ candidates: z.array(Q3Candidate), warnings: z.array(z.string()) })
const targets = [['2', 2, 2], ['3', 3, 3], ['4–5', 4, 5]] as const

export function q3Plan(room: Room, baseline: Layout, participant: Participant, context: Context, seed: number) {
  const bank = bankFor(room, seed)
  const support = participant.cohort === 'test-b'
  const warnings: string[] = []
  const annotate = (candidate: Candidate, source: z.infer<typeof Bank>, band: Band | null): Q3Candidate => {
    const count = distance(room, baseline, candidate.layout)
    return {
      ...candidate, bank: source, targetBand: band, reference: band === null, distance: count,
      actualBand: count >= 4 ? '4–5' : String(count) as Q3Candidate['actualBand'], seed, context,
      split: support ? 'support' : participant.cohort === 'validation' ? 'validation' : source === 'reserved' ? 'held_out' : 'fit',
    }
  }
  const references = bank.references.map(id => annotate(decodeCandidate(room, id), 'development', null))
  const chosen = new Set([layoutId(room, baseline), ...bank.references])
  const variants: Q3Candidate[] = []
  if (!support) {
    for (const source of Bank.options) {
      const pool = shuffled(bank[source], seed, participant.id, room.id, context, 'q3-pool', source)
        .filter(id => !chosen.has(id))
        .map(id => decodeCandidate(room, id))
        .map(candidate => ({ candidate, moved: distance(room, baseline, candidate.layout) }))
        .filter(item => item.moved >= 2)
      for (const [band, min, max] of targets) {
        const gap = (moved: number) => Math.max(min - moved, moved - max, 0)
        const selection = pool.filter(item => !chosen.has(item.candidate.id))
          .sort((a, b) => gap(a.moved) - gap(b.moved))[0]
        if (!selection) {
          warnings.push(`${source} has no available layout for band ${band}.`)
          continue
        }
        if (gap(selection.moved)) warnings.push(`${source} band ${band} used distance ${selection.moved}.`)
        chosen.add(selection.candidate.id)
        variants.push(annotate(selection.candidate, source, band))
      }
    }
  }
  return {
    candidates: shuffled([...references, ...variants], seed, participant.id, room.id, context, 'q3-order'),
    warnings,
  }
}

export const Cell = z.object({
  id: z.string(), objectId: z.string(), destinationId: z.string(),
  kind: z.enum(['original', 'impossible', 'rated_cell', 'outside_support']),
  split: Split.nullable(),
}).readonly()
export type Cell = z.infer<typeof Cell>
export function singleMove(baseline: Layout, cell: Pick<Cell, 'objectId' | 'destinationId'>): Layout {
  return { ...baseline, [cell.objectId]: cell.destinationId }
}

export function q2Plan(room: Room, baseline: Layout, participant: Participant, context: Context, seed: number, holdout: boolean): Cell[] {
  const cells = room.objects.flatMap(object => room.destinations.map(destination => {
    const cell = { id: `${object.id}/${destination.id}`, objectId: object.id, destinationId: destination.id }
    const kind = baseline[object.id] === destination.id ? 'original'
      : feasible(room, singleMove(baseline, cell)) ? 'rated_cell' : 'impossible'
    return { ...cell, kind } as const
  }))
  const alternatives = cells.filter(cell => cell.kind === 'rated_cell')
  const support = new Set(shuffled(alternatives, seed, participant.id, room.id, context, 'q2-support')
    .slice(0, 4).map(cell => cell.id))
  const reserved = new Set(room.objects.flatMap(object => {
    const available = alternatives.filter(cell => cell.objectId === object.id)
    return holdout && available.length >= 2
      ? [shuffled(available, seed, participant.id, room.id, context, 'q2-reserve', object.id)[0].id] : []
  }))
  return cells.map(cell => {
    if (cell.kind !== 'rated_cell') return { ...cell, split: null }
    if (participant.cohort === 'test-b') {
      return support.has(cell.id) ? { ...cell, split: 'support' } : { ...cell, kind: 'outside_support', split: null }
    }
    const split = participant.cohort === 'validation' ? 'validation' : reserved.has(cell.id) ? 'held_out' : 'fit'
    return { ...cell, split }
  })
}

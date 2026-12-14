import { z } from 'zod'
import { bankFor, decodeCandidate } from './candidates'
import { shuffled } from './random'
import { Candidate, CandidateShape, Person, feasible, layoutId } from './rooms'
import type { Pair } from './cohorts'
import type { Room } from './rooms'
import predictions from './predictions.json' with { type: 'json' }

const TaskShape = z.object({
  id: z.string(), statement: z.string(), seed: z.number().int(), context: z.literal('C'),
})
export const Task = TaskShape.readonly()
export const PairTask = TaskShape.extend({ candidates: z.array(Candidate).length(4).readonly() }).readonly()
export type PairTask = z.infer<typeof PairTask>
export const FixtureMode = z.enum(['duplicate', 'abstention'])
export type FixtureMode = z.infer<typeof FixtureMode>
export const MethodId = z.enum(['M1', 'M2'])
export const ModelProposal = z.discriminatedUnion('status', [
  z.object({ methodId: MethodId, status: z.literal('layout'), candidateId: z.string(), alias: z.string() }),
  z.object({ methodId: MethodId, status: z.literal('no_output') }),
]).readonly()
export const AnonymousProposal = CandidateShape.extend({ alias: z.enum(['X', 'Y']) }).readonly()
export const EvaluationTask = TaskShape.extend({
  lockedAt: z.iso.datetime(), fixture: z.literal('precomputed-illustrative-v1'),
  anonymous: z.array(AnonymousProposal).readonly(),
  methodMap: z.array(ModelProposal).length(2).readonly(),
  order: z.record(Person, z.array(z.string()).readonly()).readonly(),
}).readonly()
export type EvaluationTask = z.infer<typeof EvaluationTask>

function fixtures(room: Room) {
  return predictions[room.id].map(indices => {
    const layout = Object.fromEntries(room.objects.map((object, index) => [object.id, room.destinations[indices[index]].id]))
    if (!feasible(room, layout)) throw new Error(`Infeasible frozen fixture for ${room.id}`)
    return { id: layoutId(room, layout), layout }
  })
}

export function pairTasks(room: Room, pair: Pair, seed: number): PairTask[] {
  const excluded = new Set(fixtures(room).map(item => item.id))
  const bank = bankFor(room, seed)
  const source = pair.cohort === 'development' ? bank.development : [...bank.development, ...bank.reserved]
  return room.shared.map((statement, index) => {
    const ids = shuffled(source.filter(id => !excluded.has(id)), seed, pair.id, room.id, 'C', 'q4-task', index).slice(0, 4)
    ids.forEach(id => excluded.add(id))
    return {
      id: `${pair.id}/q4/${index + 1}`, seed, statement, context: 'C',
      candidates: ids.map(id => decodeCandidate(room, id)),
    }
  })
}

export function evaluationTasks(room: Room, pair: Pair, seed: number, mode: FixtureMode, lockedAt: string): EvaluationTask[] {
  const frozen = fixtures(room)
  return room.evaluation.map((statement, index) => {
    const id = `${pair.id}/evaluation/${index + 1}`
    const first = frozen[index * 2]
    const second = index === 0 ? frozen[1] : mode === 'duplicate' ? first : null
    const outputs = [first, second]
    const distinct = outputs.filter((item, position) => item && outputs.indexOf(item) === position).filter(item => item !== null)
    const anonymous = shuffled(distinct, seed, pair.id, room.id, 'C', id, 'alias')
      .map((item, position) => ({ ...item, alias: position ? 'Y' as const : 'X' as const }))
    return {
      id, statement, seed, lockedAt, context: 'C', fixture: 'precomputed-illustrative-v1',
      anonymous, methodMap: MethodId.options.map((methodId, position) => {
        const proposal = outputs[position]
        return proposal
          ? { methodId, status: 'layout', candidateId: proposal.id, alias: anonymous.find(item => item.id === proposal.id)!.alias }
          : { methodId, status: 'no_output' }
      }),
      order: {
        A: shuffled(anonymous.map(item => item.alias), seed, pair.members[0].id, room.id, 'C', id, 'order'),
        B: shuffled(anonymous.map(item => item.alias), seed, pair.members[1].id, room.id, 'C', id, 'order'),
      },
    }
  })
}

import { z } from 'zod'
import { bankFor, CandidateBank, q2Plan, q3Plan, Cell, Q3Plan } from './candidates'
import { cohortManifest, contextOrder, counterpart, isHeldOut, Pair, Participant } from './cohorts'
import { Candidate, Context, FeasibilityConstraint, Layout, Person, feasible, layoutId, people, roomById, rule } from './rooms'
import type { Room } from './rooms'
import { EvaluationTask, FixtureMode, PairTask, evaluationTasks, pairTasks } from './tasks'

export const Score = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
export type Score = z.infer<typeof Score>
const Timestamp = z.iso.datetime()
export const Rating = z.discriminatedUnion('status', [
  z.object({ status: z.literal('rated'), value: Score, at: Timestamp }),
  z.object({ status: z.literal('skipped'), at: Timestamp }),
])
export type Rating = z.infer<typeof Rating>
const Rated = Rating.options[0]
const Ratings = z.record(z.string(), Rating)
const Scores = z.record(z.string(), Rated)
export const PrivateChoice = z.object({ option: z.enum(['A', 'B', 'C', 'D', 'none']), at: Timestamp })
const PrivateSubmission = z.object({ ratings: Scores, choice: PrivateChoice.nullable() })
const OutcomeBase = { submittedBy: Person, at: Timestamp }
export const Reason = z.enum(['supports_both', 'leaves_shared_space', 'easy_to_reach', 'compromise', 'other'])
export const JointOutcome = z.discriminatedUnion('origin', [
  z.object({ origin: z.literal('no_agreement'), ...OutcomeBase }),
  z.object({ origin: z.literal('candidate'), ...OutcomeBase, final: Candidate, reason: Reason }),
  z.object({ origin: z.literal('constructed'), ...OutcomeBase, final: Candidate, reason: Reason }),
])
export const Endorsement = Rated.extend({ candidateId: z.string() })
const Solo = z.object({
  context: Context, openedAt: Timestamp, layout: Layout, q1LockedAt: Timestamp.nullable(),
  q2Cells: z.array(Cell), q2Ratings: Ratings, q2LockedAt: Timestamp.nullable(),
  q3: Q3Plan.nullable(), q3Ratings: Scores, q3LockedAt: Timestamp.nullable(),
})
const Paired = z.object({
  task: PairTask, private: z.record(Person, PrivateSubmission),
  joint: JointOutcome.nullable(), endorsements: z.partialRecord(Person, Endorsement),
})
const Assessment = z.object({
  task: EvaluationTask, ratings: z.record(Person, Scores), locked: z.partialRecord(Person, Timestamp),
})
export const SessionEvent = z.object({
  index: z.number().int().positive(), at: Timestamp, type: z.string(),
  actor: z.union([Person, z.literal('facilitator')]), target: z.string(),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
}).readonly()
export const SessionShape = z.object({
  version: z.literal('phase3-supervisor-1.0.0'), data_kind: z.enum(['demonstration', 'demo_fixture']),
  id: z.string(), seed: z.number().int(), startedAt: Timestamp, completedAt: Timestamp.nullable(),
  constraint: FeasibilityConstraint, participant: Participant, initialPerson: Person,
  assignedPair: Pair, activePair: Pair.nullable(), bank: CandidateBank, contextOrder: z.array(Context),
  holdout: z.boolean(), fixtureMode: FixtureMode, solo: z.array(Solo),
  partnerSupport: z.array(Solo).max(1), paired: z.array(Paired), assessment: z.array(Assessment), events: z.array(SessionEvent),
})
export type Session = z.infer<typeof SessionShape>
type Paired = z.infer<typeof Paired>
type Assessment = z.infer<typeof Assessment>

type Placement = { objectId: string; destinationId: string; input: 'click' | 'drag' | 'fixture' }
type Joint = { origin: 'no_agreement' } | { origin: 'candidate' | 'constructed'; layout: Layout; reason: z.infer<typeof Reason> }
type SoloCommand =
  | ({ type: 'q1_place'; context: Context } & Placement)
  | { type: 'q1_remove'; context: Context; objectId: string }
  | { type: 'q1_lock' | 'q2_lock' | 'q3_lock'; context: Context }
  | { type: 'q2_rate'; context: Context; target: string; value: Score | 'skipped' }
  | { type: 'q3_rate'; context: Context; target: string; value: Score }

export type Command =
  | (SoloCommand & { actor?: Person })
  | { type: 'support_open' }
  | { type: 'pair_start'; pairId: string }
  | { type: 'q4_rate'; task: string; actor: Person; target: string; value: Score }
  | { type: 'evaluation_rate'; task: string; actor: Person; target: string; value: Score }
  | { type: 'q4_choice'; task: string; actor: Person; option: z.infer<typeof PrivateChoice>['option'] }
  | { type: 'q4_joint'; task: string; actor: Person; outcome: Joint }
  | { type: 'q4_endorse'; task: string; actor: Person; value: Score }
  | { type: 'evaluation_lock'; task: string; actor: Person }
  | { type: 'complete' }

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function event(session: Session, at: string, type: string, actor: z.infer<typeof SessionEvent>['actor'], target: string,
  details: z.infer<typeof SessionEvent>['details'] = {}) {
  session.events.push({ index: session.events.length + 1, at, type, actor, target, details })
}

export function startSession(input: {
  id: string; seed: number; pair: Pair; person: Person; at: string; holdout: boolean; fixtureMode: FixtureMode; guided: boolean
}): Session {
  const participant = counterpart(input.pair, input.person)
  const room = roomById(participant.room)
  const order = contextOrder(input.seed, participant)
  const session: Session = {
    version: 'phase3-supervisor-1.0.0', data_kind: input.guided ? 'demo_fixture' : 'demonstration',
    id: input.id, seed: input.seed, startedAt: input.at, completedAt: null,
    participant, initialPerson: input.person, assignedPair: input.pair, activePair: null,
    constraint: rule, bank: bankFor(room, input.seed), contextOrder: order,
    holdout: input.holdout, fixtureMode: input.fixtureMode, solo: [],
    partnerSupport: [], paired: [], assessment: [], events: [],
  }
  event(session, input.at, 'session_started', input.person, participant.id)
  openContext(session, input.at)
  return session
}

function openContext(session: Session, at: string, partner = false) {
  const entries = partner ? session.partnerSupport : session.solo
  const context = partner ? Context.enum.A : session.contextOrder[entries.length]
  if (!context) return
  entries.push({
    context, openedAt: at, layout: {}, q1LockedAt: null, q2Cells: [], q2Ratings: {}, q2LockedAt: null,
    q3: null, q3Ratings: {}, q3LockedAt: null,
  })
  event(session, at, 'context_opened', partner ? partnerActor(session) : session.initialPerson, context)
}

const rated = (value: Score, at: string): z.infer<typeof Rated> => ({ status: 'rated', value: Score.parse(value), at })

function soloCommand(session: Session, command: Extract<Command, { context: Context }>, room: Room, at: string) {
  const actor = command.actor ?? session.initialPerson
  const partner = actor !== session.initialPerson
  check(!session.activePair && (!partner || (session.participant.cohort === 'test-b' && soloDone(session))), 'That private solo screen is unavailable.')
  const solo = (partner ? session.partnerSupport : session.solo).at(-1)
  const participant = partner ? counterpart(session.assignedPair, actor) : session.participant
  check(solo?.context === command.context && !solo.q3LockedAt, 'This context is locked or has not opened.')
  const details: z.infer<typeof SessionEvent>['details'] = { context: solo.context }
  let target: string = solo.context
  switch (command.type) {
    case 'q1_place': {
      check(!solo.q1LockedAt, 'The preferred arrangement is locked.')
      check(command.input !== 'fixture' || session.data_kind === 'demo_fixture', 'Fixture actions require a guided session.')
      const layout = { ...solo.layout, [command.objectId]: command.destinationId }
      check(feasible(room, layout, false), 'That move exceeds the available space.')
      solo.layout = layout
      Object.assign(details, { objectId: command.objectId, destinationId: command.destinationId, input: command.input })
      break
    }
    case 'q1_remove': {
      check(!solo.q1LockedAt && solo.layout[command.objectId], 'Only a placed object can return to the tray.')
      const layout = { ...solo.layout }
      delete layout[command.objectId]
      solo.layout = layout
      details.objectId = command.objectId
      break
    }
    case 'q1_lock':
      check(!solo.q1LockedAt && feasible(room, solo.layout), 'Arrange all five objects in feasible locations.')
      solo.q1LockedAt = at
      solo.q2Cells = q2Plan(room, solo.layout, participant, solo.context, session.seed, session.holdout)
      solo.q3 = q3Plan(room, solo.layout, participant, solo.context, session.seed)
      details.layoutId = layoutId(room, solo.layout)
      break
    case 'q2_rate':
      check(solo.q1LockedAt && !solo.q2LockedAt && solo.q2Cells.some(cell => cell.id === command.target && cell.kind === 'rated_cell'),
        'That move is unavailable for rating.')
      solo.q2Ratings[command.target] = command.value === 'skipped' ? { status: 'skipped', at } : rated(command.value, at)
      target = command.target
      details.answer = command.value
      break
    case 'q2_lock':
      check(solo.q1LockedAt && !solo.q2LockedAt && solo.q2Cells.every(cell =>
        cell.kind !== 'rated_cell' || solo.q2Ratings[cell.id]?.status === 'rated'), 'Rate every feasible move before continuing.')
      solo.q2LockedAt = at
      break
    case 'q3_rate':
      check(solo.q2LockedAt && solo.q3?.candidates.some(candidate => candidate.id === command.target),
        'That layout is unavailable for rating.')
      solo.q3Ratings[command.target] = rated(command.value, at)
      target = command.target
      details.answer = command.value
      break
    case 'q3_lock':
      check(solo.q2LockedAt && solo.q3?.candidates.every(candidate => solo.q3Ratings[candidate.id]),
        'Rate all shown arrangements before continuing.')
      solo.q3LockedAt = at
      break
  }
  event(session, at, command.type, actor, target, details)
  if (command.type === 'q3_lock' && !partner) openContext(session, at)
}

export function soloDone(session: Session) {
  return session.solo.length === session.contextOrder.length && session.solo.every(solo => solo.q3LockedAt)
}

export function partnerActor(session: Session): Person {
  return session.initialPerson === 'A' ? 'B' : 'A'
}

export function pairOptions(session: Session) {
  const options = [session.assignedPair]
  if (session.participant.cohort === 'development') {
    const rePair = cohortManifest(session.seed).find(pair => pair.cohort === 'test-a' &&
      pair.members.some(person => person.id === session.participant.id))
    if (rePair) options.push(rePair)
  }
  return options
}

export function pairTaskDone(item: Paired) {
  return item.joint?.origin === 'no_agreement' || Boolean(item.joint && item.endorsements.A && item.endorsements.B)
}

export function assessmentDone(item: Assessment) {
  return Boolean(item.locked.A && item.locked.B)
}

export function pairView(item: Paired, actor: Person) {
  return {
    task: item.task, own: item.private[actor], bothLocked: people.every(person => item.private[person].choice),
    joint: item.joint, endorsed: Boolean(item.endorsements[actor]), done: pairTaskDone(item),
  }
}

export function assessmentView(item: Assessment, actor: Person) {
  return {
    id: item.task.id, statement: item.task.statement, locked: Boolean(item.locked[actor]), ratings: item.ratings[actor],
    proposals: item.task.order[actor].map(alias => item.task.anonymous.find(item => item.alias === alias)!),
  }
}

function pairCommand(item: Paired, command: Extract<Command, { task: string }> & { type: `q4_${string}` }, room: Room, at: string) {
  const { actor } = command
  const own = item.private[actor]
  switch (command.type) {
    case 'q4_rate':
      check(!own.choice && item.task.candidates.some(candidate => candidate.id === command.target), 'Private ratings are locked or unavailable.')
      own.ratings[command.target] = rated(command.value, at)
      break
    case 'q4_choice':
      check(!own.choice && item.task.candidates.every(candidate => own.ratings[candidate.id]), 'Rate all four candidates before locking a choice.')
      own.choice = PrivateChoice.parse({ option: command.option, at })
      break
    case 'q4_joint': {
      check(!item.joint && people.every(person => item.private[person].choice), 'Both private choices must be locked before the joint decision.')
      const outcome = command.outcome
      if (outcome.origin === 'no_agreement') {
        item.joint = { origin: outcome.origin, submittedBy: actor, at }
        break
      }
      check(feasible(room, outcome.layout), 'The joint layout must be complete and feasible.')
      const id = layoutId(room, outcome.layout)
      const listed = item.task.candidates.some(candidate => candidate.id === id)
      check(listed === (outcome.origin === 'candidate'), 'Use an existing candidate or construct a distinct layout.')
      item.joint = { origin: outcome.origin, submittedBy: actor, at, final: { id, layout: outcome.layout }, reason: Reason.parse(outcome.reason) }
      break
    }
    case 'q4_endorse':
      check(item.joint && item.joint.origin !== 'no_agreement' && !item.endorsements[actor], 'No endorsement is open for this person.')
      item.endorsements[actor] = { ...rated(command.value, at), candidateId: item.joint.final.id }
      break
  }
}

export function transition(previous: Session, command: Command, at: string): Session {
  check(!previous.completedAt, 'This demonstration is complete.')
  Timestamp.parse(at)
  check(at >= previous.events.at(-1)!.at, 'The event clock moved backwards.')
  const session = structuredClone(previous)
  const room = roomById(session.participant.room)
  if ('context' in command) {
    soloCommand(session, command, room, at)
    return session
  }
  if (command.type === 'support_open') {
    check(session.participant.cohort === 'test-b' && soloDone(session) && !session.partnerSupport.length,
      'The second support session is unavailable.')
    event(session, at, command.type, 'facilitator', session.assignedPair.id)
    openContext(session, at, true)
    return session
  }
  if (command.type === 'pair_start') {
    check(!session.activePair && soloDone(session), 'Complete the individual tasks before starting paired tasks.')
    check(session.participant.cohort !== 'test-b' || session.partnerSupport[0]?.q3LockedAt,
      'Both Test B participants need to finish their limited support questions.')
    const pair = pairOptions(session).find(item => item.id === command.pairId)
    check(pair, 'That pair is unavailable for this participant.')
    session.activePair = pair
    session.paired = pairTasks(room, pair, session.seed).map(task => ({
      task, private: { A: { ratings: {}, choice: null }, B: { ratings: {}, choice: null } }, joint: null, endorsements: {},
    }))
    if (isHeldOut(pair.cohort)) {
      session.assessment = evaluationTasks(room, pair, session.seed, session.fixtureMode, at)
        .map(task => ({ task, ratings: { A: {}, B: {} }, locked: {} }))
    }
    event(session, at, command.type, 'facilitator', pair.id)
    return session
  }
  if (command.type === 'complete') {
    check(session.activePair && session.paired.every(pairTaskDone) && session.assessment.every(assessmentDone),
      'Finish the assigned tasks before completing the demo.')
    session.completedAt = at
    event(session, at, command.type, 'facilitator', session.id)
    return session
  }
  if (command.type === 'evaluation_rate' || command.type === 'evaluation_lock') {
    check(session.activePair && isHeldOut(session.activePair.cohort) && session.paired.every(pairTaskDone),
      'Only held-out pairs with completed paired tasks can assess the frozen proposals.')
    const item = session.assessment.find(item => !assessmentDone(item))
    check(item?.task.id === command.task && !item.locked[command.actor], 'This review is locked or unavailable.')
    if (command.type === 'evaluation_rate') {
      check(item.task.order[command.actor].includes(command.target), 'That anonymous proposal is unavailable.')
      item.ratings[command.actor][command.target] = rated(command.value, at)
    } else {
      check(item.task.order[command.actor].every(alias => item.ratings[command.actor][alias]), 'Rate every proposal before locking.')
      item.locked[command.actor] = at
    }
  } else {
    const item = session.paired.find(item => !pairTaskDone(item))
    check(item?.task.id === command.task, 'This shared task is closed or has not started.')
    pairCommand(item, command, room, at)
  }
  const details: z.infer<typeof SessionEvent>['details'] = {}
  if ('target' in command) details.stimulus = command.target
  if ('value' in command) details.answer = command.value
  if ('option' in command) details.option = command.option
  if ('outcome' in command) details.origin = command.outcome.origin
  event(session, at, command.type, command.actor, command.task, details)
  return session
}

export function evaluationMetrics(session: Session) {
  const room = roomById(session.participant.room)
  const assessed = session.assessment.filter(assessmentDone)
  return ['M1', 'M2'].map(methodId => {
    let coverage = 0
    let success = 0
    for (const item of assessed) {
      const proposal = item.task.methodMap.find(entry => entry.methodId === methodId)!
      if (proposal.status === 'no_output') continue
      coverage++
      const shown = item.task.anonymous.find(candidate => candidate.id === proposal.candidateId)!
      if (feasible(room, shown.layout) && people.every(person => item.ratings[person][proposal.alias]?.value >= 4)) success++
    }
    return { methodId, tasks: assessed.length, coverage, success }
  })
}

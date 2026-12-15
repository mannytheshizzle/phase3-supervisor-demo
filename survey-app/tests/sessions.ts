import { cohortManifest } from '../src/domain/cohorts'
import { decodeCandidate } from '../src/domain/candidates'
import { layoutId, roomById } from '../src/domain/rooms'
import type { Person, RoomId } from '../src/domain/rooms'
import { startSession, transition } from '../src/domain/session'
import type { Command, Score, Session } from '../src/domain/session'
import type { Cohort } from '../src/domain/cohorts'
import type { FixtureMode } from '../src/domain/tasks'

const time = '2026-12-15T00:00:00.000Z'
export const step = (session: Session, command: Command) => transition(session, command, time)
export const seed = 31415

export function example(roomId: RoomId = 'study', cohort: Cohort = 'development', fixtureMode: FixtureMode = 'duplicate') {
  const pair = cohortManifest(seed).find(item => item.room === roomId && item.cohort === cohort)!
  return startSession({ id: 'demo-fixture-01', seed, pair, person: 'A', at: time, holdout: true, fixtureMode, guided: true })
}

export function fillContext(session: Session, actor: Person = session.initialPerson) {
  const room = roomById(session.participant.room)
  const partner = actor !== session.initialPerson
  const entry = (state: Session) => (partner ? state.partnerSupport : state.solo).at(-1)!
  const context = entry(session).context
  const layout = decodeCandidate(room, session.bank.references[1]).layout
  let next = session
  for (const object of room.objects) {
    next = step(next, { type: 'q1_place', context, actor, objectId: object.id, destinationId: layout[object.id], input: 'fixture' })
  }
  next = step(next, { type: 'q1_lock', context, actor })
  for (const cell of entry(next).q2Cells.filter(cell => cell.kind === 'rated_cell')) {
    next = step(next, { type: 'q2_rate', context, actor, target: cell.id, value: 3 })
  }
  next = step(next, { type: 'q2_lock', context, actor })
  for (const candidate of entry(next).q3!.candidates) {
    next = step(next, { type: 'q3_rate', context, actor, target: candidate.id, value: 4 })
  }
  return step(next, { type: 'q3_lock', context, actor })
}

export function fillSolo(session: Session) {
  let next = session
  for (const _ of session.contextOrder) next = fillContext(next)
  return next
}

export function privateAnswers(session: Session, index: number, actor: Person) {
  const task = session.paired[index].task
  let next = session
  for (const candidate of task.candidates) {
    next = step(next, { type: 'q4_rate', task: task.id, actor, target: candidate.id, value: actor === 'A' ? 4 : 3 })
  }
  return step(next, { type: 'q4_choice', task: task.id, actor, option: actor === 'A' ? 'A' : 'none' })
}

export function fillPair(session: Session) {
  let next = session
  for (let index = 0; index < session.paired.length; index++) {
    const task = next.paired[index].task
    next = privateAnswers(privateAnswers(next, index, 'A'), index, 'B')
    const room = roomById(session.participant.room)
    const newId = session.bank.references.find(id => !task.candidates.some(candidate => candidate.id === id))!
    const constructed = decodeCandidate(room, newId)
    if (!index) {
      next = step(next, { type: 'q4_joint', task: task.id, actor: 'A', outcome: {
        origin: 'constructed', layout: constructed.layout, reason: 'compromise',
      } })
      next = step(next, { type: 'q4_endorse', task: task.id, actor: 'A', value: 5 })
      next = step(next, { type: 'q4_endorse', task: task.id, actor: 'B', value: 2 })
    } else {
      next = step(next, { type: 'q4_joint', task: task.id, actor: 'B', outcome: { origin: 'no_agreement' } })
    }
  }
  return next
}

export function fillAssessment(session: Session, first: Score = 4, second: Score = 5) {
  let next = session
  for (const { task } of session.assessment) {
    for (const actor of ['A', 'B'] as const) {
      for (const alias of task.order[actor]) {
        next = step(next, { type: 'evaluation_rate', task: task.id, actor, target: alias, value: actor === 'A' ? first : second })
      }
      next = step(next, { type: 'evaluation_lock', task: task.id, actor })
    }
  }
  return next
}

export function completeFixture() {
  const solo = fillSolo(example())
  const pair = cohortManifest(seed).find(item => item.cohort === 'test-a' && item.members.some(person => person.id === solo.participant.id))!
  const paired = step(solo, { type: 'pair_start', pairId: pair.id })
  return step(fillAssessment(fillPair(paired)), { type: 'complete' })
}

export function candidateId(roomId: RoomId, session: Session) {
  return layoutId(roomById(roomId), session.solo[0].layout)
}

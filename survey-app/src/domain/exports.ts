import { z } from 'zod'
import { cohortManifest, counterpart } from './cohorts'
import { layoutId, people, roomById, Context, Person } from './rooms'
import { evaluationMetrics, Reason, Score, SessionShape, partnerActor, startSession, transition } from './session'
import type { Command, Session } from './session'
import { singleMove } from './candidates'

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') return Object.fromEntries(
    Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, canonical(child)]),
  )
  return value
}

type Event = Session['events'][number]
function replayCommand(record: Session, item: Event): Command {
  const { type, target, details } = item
  switch (type) {
    case 'q1_place':
      return { type, actor: Person.parse(item.actor), context: Context.parse(details.context), objectId: String(details.objectId),
        destinationId: String(details.destinationId), input: z.enum(['click', 'drag', 'fixture']).parse(details.input) }
    case 'q1_remove':
      return { type, actor: Person.parse(item.actor), context: Context.parse(details.context), objectId: String(details.objectId) }
    case 'q1_lock': case 'q2_lock': case 'q3_lock':
      return { type, actor: Person.parse(item.actor), context: Context.parse(target) }
    case 'q2_rate':
      return { type, actor: Person.parse(item.actor), context: Context.parse(details.context), target, value: details.answer === 'skipped' ? 'skipped' : Score.parse(details.answer) }
    case 'q3_rate':
      return { type, actor: Person.parse(item.actor), context: Context.parse(details.context), target, value: Score.parse(details.answer) }
    case 'support_open': return { type }
    case 'pair_start':
      return { type, pairId: target }
    case 'q4_rate': case 'evaluation_rate':
      return { type, task: target, actor: Person.parse(item.actor), target: String(details.stimulus), value: Score.parse(details.answer) }
    case 'q4_choice':
      return { type, task: target, actor: Person.parse(item.actor), option: z.enum(['A', 'B', 'C', 'D', 'none']).parse(details.option) }
    case 'q4_joint': {
      const joint = record.paired.find(entry => entry.task.id === target)?.joint
      if (!joint) throw new Error('Missing joint outcome.')
      const outcome = joint.origin === 'no_agreement' ? { origin: joint.origin }
        : { origin: joint.origin, layout: joint.final.layout, reason: Reason.parse(joint.reason) }
      return { type, task: target, actor: Person.parse(item.actor), outcome }
    }
    case 'q4_endorse':
      return { type, task: target, actor: Person.parse(item.actor), value: Score.parse(details.answer) }
    case 'evaluation_lock':
      return { type, task: target, actor: Person.parse(item.actor) }
    case 'complete':
      return { type }
    default:
      throw new Error(`Unknown event type ${type}.`)
  }
}

export function verifySession(input: unknown): Session {
  const record = SessionShape.parse(input)
  const pair = cohortManifest(record.seed).find(item => item.id === record.assignedPair.id)
  if (!pair) throw new Error('The assignment is outside the configured cohort manifest.')
  let replayed = startSession({
    id: record.id, seed: record.seed, pair, person: record.initialPerson, at: record.startedAt,
    holdout: record.holdout, guided: record.data_kind === 'demo_fixture', fixtureMode: record.fixtureMode,
  })
  for (const item of record.events.filter(event => !['session_started', 'context_opened'].includes(event.type))) {
    replayed = transition(replayed, replayCommand(record, item), item.at)
  }
  if (JSON.stringify(canonical(record)) !== JSON.stringify(canonical(replayed))) {
    throw new Error('Session data and event history disagree.')
  }
  return record
}

export const sessionJsonSchema = z.toJSONSchema(SessionShape, { target: 'draft-2020-12' })
type Row = Record<string, string | number | boolean | null | undefined>

export function toCsv(rows: Row[], extraColumns: string[] = []) {
  const keys = [...new Set([...extraColumns, ...rows.flatMap(row => Object.keys(row))])]
  const escape = (value: Row[string]) => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  return [keys.map(escape).join(','), ...rows.map(row => keys.map(key => escape(row[key])).join(','))].join('\r\n') + '\r\n'
}

export function coverage(session: Session, includePartner = false) {
  const entries = includePartner ? [...session.solo, ...session.partnerSupport] : session.solo
  const cells = entries.flatMap(solo => solo.q2Cells.map(cell => ({ cell, rating: solo.q2Ratings[cell.id] })))
  const candidates = entries.flatMap(solo => solo.q3?.candidates.map(candidate => ({ candidate, rating: solo.q3Ratings[candidate.id] })) ?? [])
  return {
    q1: entries.filter(solo => solo.q1LockedAt).length,
    contexts: session.contextOrder.length + Number(includePartner && session.participant.cohort === 'test-b'),
    q2Required: cells.filter(({ cell }) => cell.kind === 'rated_cell').length,
    q2Rated: cells.filter(({ rating }) => rating?.status === 'rated').length,
    q2Skipped: cells.filter(({ rating }) => rating?.status === 'skipped').length,
    impossible: cells.filter(({ cell }) => cell.kind === 'impossible').length,
    q3Required: candidates.length, q3Rated: candidates.filter(({ rating }) => rating).length,
    sealed: cells.filter(({ cell }) => cell.split === 'held_out').length + candidates.filter(({ candidate }) => candidate.split === 'held_out').length,
  }
}

export function responseTables(session: Session) {
  const room = roomById(session.participant.room)
  const common = { data_kind: session.data_kind, version: session.version, session_id: session.id, room_id: room.id, seed: session.seed }
  const reserved = new Set(session.bank.reserved)
  const q1: Row[] = [], q2: Row[] = [], q3: Row[] = [], q4: Row[] = [], wave3: Row[] = []
  const soloEntries = [
    ...session.solo.map(solo => ({ solo, participant: session.participant })),
    ...session.partnerSupport.map(solo => ({ solo, participant: counterpart(session.assignedPair, partnerActor(session)) })),
  ]
  for (const { solo, participant } of soloEntries) {
    const individual = { ...common, participant_id: participant.id, cohort: participant.cohort, repeated_user: participant.repeated }
    const split = participant.cohort === 'test-b' ? 'support' : participant.cohort === 'development' ? 'fit' : 'validation'
    const fields = { ...individual, context_id: solo.context, context_position: session.contextOrder.indexOf(solo.context) + 1 }
    const original = solo.q1LockedAt ? layoutId(room, solo.layout) : null
    const baselineBank = original ? reserved.has(original) ? 'reserved' : 'development' : null
    for (const object of room.objects) q1.push({
      ...fields, object_id: object.id, destination_id: solo.layout[object.id], layout_id: original,
      bank: baselineBank, status: solo.q1LockedAt ? 'locked' : solo.layout[object.id] ? 'draft' : 'absent', split,
      opened_at: solo.openedAt, locked_at: solo.q1LockedAt,
    })
    for (const cell of solo.q2Cells) {
      const rating = solo.q2Ratings[cell.id]
      const movedLayout = cell.kind === 'rated_cell' ? layoutId(room, singleMove(solo.layout, cell)) : null
      q2.push({
        ...fields, object_id: cell.objectId, destination_id: cell.destinationId, cell_id: cell.id,
        original_layout_id: original, layout_id: movedLayout, baseline_bank: baselineBank,
        bank: movedLayout ? reserved.has(movedLayout) ? 'reserved' : 'development' : null,
        status: cell.kind === 'rated_cell' ? rating?.status ?? 'absent' : cell.kind,
        rating: rating?.status === 'rated' ? rating.value : null, at: rating?.at, split: cell.split,
      })
    }
    solo.q3?.candidates.forEach((candidate, index) => {
      const rating = solo.q3Ratings[candidate.id]
      q3.push({ ...fields, layout_id: candidate.id, position: index + 1, bank: candidate.bank, split: candidate.split,
        source: candidate.reference ? 'reference' : 'personalized', planned_band: candidate.targetBand, actual_band: candidate.actualBand,
        distance: candidate.distance, status: rating?.status ?? 'absent', rating: rating?.value, at: rating?.at })
    })
  }
  const pair = session.activePair
  if (pair) {
    const pairFields = { ...common, pair_id: pair.id, cohort: pair.cohort, edge: pair.edge, context_id: 'C' }
    for (const item of session.paired) {
      const fields = { ...pairFields, task_id: item.task.id }
      people.forEach((actor, personIndex) => {
        const person = { ...fields, actor, participant_id: pair.members[personIndex].id, repeated_user: pair.members[personIndex].repeated }
        const own = item.private[actor]
        item.task.candidates.forEach((candidate, index) => {
          const rating = own.ratings[candidate.id]
          q4.push({ ...person, question: 'Q4a', position: index + 1, option: 'ABCD'[index], layout_id: candidate.id, rating: rating?.value,
            status: rating?.status ?? 'absent', at: rating?.at, locked_at: own.choice?.at })
        })
        q4.push({ ...person, question: 'Q4b', option: own.choice?.option, at: own.choice?.at, status: own.choice ? 'locked' : 'absent' })
        const endorsement = item.endorsements[actor]
        q4.push({ ...person, question: 'Q4d', status: item.joint?.origin === 'no_agreement' ? 'no_agreement' : endorsement?.status ?? 'absent',
          layout_id: item.joint && 'final' in item.joint ? item.joint.final.id : null, rating: endorsement?.value, at: endorsement?.at })
      })
      const joint = item.joint
      q4.push({ ...fields, question: 'Q4c', status: joint?.origin ?? 'absent', actor: joint?.submittedBy, at: joint?.at,
        layout_id: joint && 'final' in joint ? joint.final.id : null, reason: joint && 'reason' in joint ? joint.reason : null })
    }
    for (const item of session.assessment) {
      people.forEach((actor, personIndex) => {
        const person = { ...pairFields, task_id: item.task.id, actor, participant_id: pair.members[personIndex].id,
          repeated_user: pair.members[personIndex].repeated, locked_at: item.locked[actor], fixture: item.task.fixture }
        // Duplicate outputs share one stored answer. The export maps that answer to both method IDs.
        for (const proposal of item.task.methodMap) {
          if (proposal.status === 'no_output') {
            wave3.push({ ...person, method_id: proposal.methodId, status: 'no_output' })
            continue
          }
          const rating = item.ratings[actor][proposal.alias]
          wave3.push({ ...person, method_id: proposal.methodId, alias: proposal.alias, layout_id: proposal.candidateId,
            position: item.task.order[actor].indexOf(proposal.alias) + 1, status: rating?.status ?? 'absent', rating: rating?.value, at: rating?.at })
        }
      })
    }
  }
  return { q1, q2, q3, q4, wave3 }
}

export function fitExport(input: unknown) {
  const session = verifySession(input)
  // Allow-list rows and fields. The full session, event log, bank and support labels never enter this file.
  const tables = responseTables(session)
  return {
    version: session.version, data_kind: session.data_kind, purpose: 'solo_fit_only',
    q1: tables.q1.filter(row => row.split === 'fit' && row.bank === 'development' && row.status === 'locked'),
    q2: tables.q2.filter(row => row.split === 'fit' && row.bank === 'development' && row.baseline_bank === 'development' && row.status === 'rated'),
    q3: tables.q3.filter(row => row.split === 'fit' && row.bank === 'development' && row.status === 'rated'),
  }
}

export function assessmentExport(input: unknown) {
  const session = verifySession(input)
  if (!session.completedAt) throw new Error('Close the demonstration before exporting sealed responses.')
  return { session, tables: responseTables(session), metrics: evaluationMetrics(session) }
}

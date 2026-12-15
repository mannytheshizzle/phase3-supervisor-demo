import { bankFor, decodeCandidate, q2Plan, q3Plan } from './candidates'
import { cohortManifest } from './cohorts'
import type { Context, Layout, Room } from './rooms'
import type { Score } from './session'
import { evaluationTasks, pairTasks } from './tasks'
import type { FixtureMode } from './tasks'

const seed = 31415
const timestamp = '2026-12-15T00:00:00.000Z'
const sampleScores: readonly Score[] = [4, 5, 3, 2, 4]
const studyExample: Layout = {
  headphones: 'desk', notebook: 'desk', cable: 'drawer', controller: 'cabinet', 'glasses-case': 'open-shelf',
}

// Read-only stimuli and example answers for the separate preview route.
export function previewSolo(room: Room, context: Context) {
  const participant = cohortManifest(seed).find(pair => pair.room === room.id && pair.cohort === 'development')!.members[0]
  const bank = bankFor(room, seed)
  const layout = room.id === 'study' && context === 'A' ? studyExample
    : decodeCandidate(room, bank.development[13 + 2 * context.charCodeAt(0)]).layout
  const cells = q2Plan(room, layout, participant, context, seed, true)
  const ratings = Object.fromEntries(cells.filter(cell => cell.kind === 'rated_cell').map((cell, index) =>
    [cell.id, { status: 'rated' as const, value: sampleScores[index % sampleScores.length], at: timestamp }]))
  const alternatives = q3Plan(room, layout, participant, context, seed).candidates
    .map((item, index) => ({ id: item.id, layout: item.layout, score: sampleScores[index % sampleScores.length] }))
  return { role: participant.role, layout, cells, ratings, alternatives }
}

export function previewPair(room: Room, taskIndex: number, fixture: FixtureMode) {
  const pair = cohortManifest(seed).find(pair => pair.room === room.id && pair.cohort === 'test-a')!
  const shared = pairTasks(room, pair, seed)[taskIndex]
  const evaluated = evaluationTasks(room, pair, seed, fixture, timestamp)[taskIndex]
  return {
    pair, shared, agreed: taskIndex === 0 ? shared.candidates[2] : undefined,
    evaluation: { statement: evaluated.statement, anonymous: evaluated.anonymous, order: evaluated.order },
  }
}

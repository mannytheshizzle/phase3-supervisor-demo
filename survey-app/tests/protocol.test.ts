import { describe, expect, it } from 'vitest'
import { bankFor, decodeCandidate, distance, enumerate, q2Plan, q3Plan, singleMove } from '../src/domain/candidates'
import { cohortManifest, contextOrder, isHeldOut, testBSupport } from '../src/domain/cohorts'
import { assessmentExport, fitExport, responseTables, sessionJsonSchema, verifySession } from '../src/domain/exports'
import { feasible, roomById, rooms } from '../src/domain/rooms'
import { assessmentView, evaluationMetrics, pairView } from '../src/domain/session'
import { evaluationTasks, pairTasks } from '../src/domain/tasks'
import { completeFixture, example, fillAssessment, fillContext, fillPair, fillSolo, privateAnswers, seed, step } from './sessions'

describe('Wave 1', () => {
  for (const room of rooms) {
    it(`stores a complete ${room.id} layout in A, B, and C`, () => {
      const session = fillSolo(example(room.id))
      expect(session.solo.map(item => item.context).sort()).toEqual(['A', 'B', 'C'])
      for (const item of session.solo) {
        expect(item.q1LockedAt).toBeTruthy()
        expect(feasible(room, item.layout)).toBe(true)
        expect(Object.keys(item.layout)).toHaveLength(5)
        expect(item.q2Cells).toHaveLength(25)
        expect(item.q2Cells.filter(cell => cell.kind === 'original')).toHaveLength(5)
        expect(item.q2Cells.filter(cell => cell.kind === 'impossible').length).toBeGreaterThan(0)
        expect(item.q2Cells.filter(cell => cell.kind === 'rated_cell').length).toBeLessThanOrEqual(20)
        expect(item.q3?.candidates).toHaveLength(8)
        expect(item.q3?.candidates.filter(candidate => candidate.reference).map(candidate => candidate.id).sort())
          .toEqual([...session.bank.references].sort())
      }
      expect(session.solo.flatMap(solo => solo.q3!.candidates).filter(item => item.split === 'fit')).toHaveLength(15)
      expect(session.solo.flatMap(solo => solo.q3!.candidates).filter(item => item.split === 'held_out')).toHaveLength(9)
      expect(verifySession(session)).toEqual(session)
    })
  }

  it('detects capacity using the whole Q2 arrangement and preserves the four unchanged placements', () => {
    const room = roomById('study')
    const baseline = { headphones: 'cabinet', notebook: 'desk', cable: 'side-table', controller: 'side-table', 'glasses-case': 'drawer' }
    expect(feasible(room, baseline)).toBe(true)
    expect(feasible(room, { 'glasses-case': 'side-table' }, false)).toBe(true)
    const session = example()
    const cells = q2Plan(room, baseline, session.participant, 'A', seed, true)
    expect(cells.find(cell => cell.id === 'glasses-case/side-table')?.kind).toBe('impossible')
    for (const cell of cells.filter(cell => cell.kind === 'rated_cell')) {
      const preview = singleMove(baseline, cell)
      expect(distance(room, preview, baseline)).toBe(1)
      expect(feasible(room, preview)).toBe(true)
    }
    for (const object of room.objects) {
      expect(cells.filter(cell => cell.objectId === object.id && cell.split === 'held_out').length).toBeLessThanOrEqual(1)
    }
  })

  it('distinguishes absent, skipped, neutral and impossible and refuses a premature lock', () => {
    let state = example()
    const context = state.contextOrder[0]
    const room = roomById('study')
    expect(() => step(state, { type: 'q1_lock', context })).toThrow('all five')
    const layout = decodeCandidate(room, state.bank.references[1]).layout
    for (const [objectId, destinationId] of Object.entries(layout)) state = step(state, { type: 'q1_place', context, objectId, destinationId, input: 'click' })
    state = step(state, { type: 'q1_lock', context })
    const [skip, neutral] = state.solo[0].q2Cells.filter(cell => cell.kind === 'rated_cell')
    state = step(state, { type: 'q2_rate', context, target: skip.id, value: 'skipped' })
    state = step(state, { type: 'q2_rate', context, target: neutral.id, value: 3 })
    expect(() => step(state, { type: 'q2_lock', context })).toThrow('every feasible')
    const rows = responseTables(state).q2
    expect(rows.find(row => row.cell_id === skip.id)?.status).toBe('skipped')
    expect(rows.find(row => row.cell_id === neutral.id)).toMatchObject({ status: 'rated', rating: 3 })
    expect(rows.some(row => row.status === 'absent')).toBe(true)
    expect(rows.some(row => row.status === 'impossible')).toBe(true)
    expect(state.solo[0].q3).toEqual(q3Plan(room, layout, state.participant, context, seed))
  })

  it('stratifies deterministic candidates by bank, checks occupancy extrema and reserves the layout bank', () => {
    for (const room of rooms) {
      const state = example(room.id)
      const bank = bankFor(room, seed)
      const pool = enumerate(room)
      expect(bank.rawCount).toBe(3125)
      expect(bank.development.length).toBe(Math.floor(pool.length * .8))
      expect(bank.development.length + bank.reserved.length).toBe(pool.length)
      expect(new Set([...bank.development, ...bank.reserved]).size).toBe(pool.length)
      const occupancy = (id: string) => new Set(Object.values(decodeCandidate(room, id).layout)).size
      expect(occupancy(bank.references[0])).toBe(Math.min(...bank.development.map(occupancy)))
      expect(occupancy(bank.references[1])).toBe(Math.max(...bank.development.map(occupancy)))
      for (const baseline of [pool[0], decodeCandidate(room, bank.references[0]), pool.at(-1)!]) {
        const plan = q3Plan(room, baseline.layout, state.participant, 'A', seed)
        expect(plan).toEqual(q3Plan(room, baseline.layout, state.participant, 'A', seed))
        expect(new Set(plan.candidates.map(item => item.id)).size).toBe(8)
        expect(plan.warnings).toEqual([])
        for (const source of ['development', 'reserved'] as const) {
          const variants = plan.candidates.filter(item => item.bank === source && !item.reference)
          expect(variants.map(item => item.actualBand).sort()).toEqual(['2', '3', '4–5'])
          for (const item of variants) {
            expect(item.id).not.toBe(baseline.id)
            expect(bank[source]).toContain(item.id)
            expect(item.distance).toBe(distance(room, baseline.layout, item.layout))
          }
        }
      }
    }
  })

  it('prevents reserved layouts, masked cells, test data and event content from entering fitting exports', () => {
    const session = completeFixture()
    const fit = fitExport(session)
    expect(fit.q3).toHaveLength(15)
    expect(fit.q2.length).toBeGreaterThan(0)
    const held = new Set(session.bank.reserved)
    for (const row of [...fit.q1, ...fit.q2, ...fit.q3]) {
      expect(row.split).toBe('fit')
      expect(held.has(String(row.layout_id))).toBe(false)
      expect(held.has(String(row.original_layout_id))).toBe(false)
    }
    expect(Object.keys(fit)).toEqual(['version', 'data_kind', 'purpose', 'q1', 'q2', 'q3'])
    expect(fitExport(fillSolo(example('study', 'validation'))).q3).toEqual([])
  })
})

describe('paired tasks and blinded assessment', () => {
  it('seals ratings and None separately, accepts a joint candidate, requires private endorsement, and records no agreement', () => {
    let session = fillSolo(example())
    session = step(session, { type: 'pair_start', pairId: session.assignedPair.id })
    const task = session.paired[0].task
    const command = { type: 'q4_joint', task: task.id, actor: 'A', outcome: {
      origin: 'candidate', layout: task.candidates[0].layout, reason: 'compromise',
    } } as const
    expect(() => step(session, command)).toThrow('Both private choices')
    session = privateAnswers(session, 0, 'A')
    expect(pairView(session.paired[0], 'B').own).toEqual({ ratings: {}, choice: null })
    expect(pairView(session.paired[0], 'B').bothLocked).toBe(false)
    expect(() => step(session, command)).toThrow('Both private choices')
    session = privateAnswers(session, 0, 'B')
    expect(session.paired[0].private.B.choice?.option).toBe('none')
    expect(() => step(session, { ...command, outcome: { ...command.outcome, origin: 'constructed' } })).toThrow('distinct layout')
    session = step(session, command)
    session = step(session, { type: 'q4_endorse', task: task.id, actor: 'A', value: 2 })
    session = step(session, { type: 'q4_endorse', task: task.id, actor: 'B', value: 5 })
    expect(session.paired[0].endorsements.A).toMatchObject({ value: 2, candidateId: task.candidates[0].id })
    const second = session.paired[1].task
    session = privateAnswers(privateAnswers(session, 1, 'A'), 1, 'B')
    session = step(session, { type: 'q4_joint', task: second.id, actor: 'B', outcome: { origin: 'no_agreement' } })
    expect(session.paired[1].joint).toMatchObject({ origin: 'no_agreement' })
    expect(session.paired[1].endorsements).toEqual({})
    expect(session.assessment).toEqual([])
  })

  for (const fixtureMode of ['duplicate', 'abstention'] as const) {
    it(`preserves independence and coverage with ${fixtureMode}`, () => {
      let state = example('living', 'test-a', fixtureMode)
      state = step(state, { type: 'pair_start', pairId: state.assignedPair.id })
      const first = state.assessment[0].task
      const second = state.assessment[1].task
      const proposal = first.order.A[0]
      const action = { type: 'evaluation_rate', task: first.id, actor: 'A', target: proposal, value: 4 } as const
      expect(() => step(state, action)).toThrow('completed paired tasks')
      state = fillPair(state)
      state = step(state, action)
      expect(assessmentView(state.assessment[0], 'B').ratings).toEqual({})
      expect(assessmentView(state.assessment[0], 'A')).not.toHaveProperty('methodMap')
      expect(first.anonymous).toHaveLength(2)
      expect(second.anonymous).toHaveLength(1)
      expect(state.assessment[1].task).toEqual(second)
      const completed = fillAssessment(state)
      expect(evaluationMetrics(completed)).toEqual([
        { methodId: 'M1', tasks: 2, coverage: 2, success: 2 },
        { methodId: 'M2', tasks: 2, coverage: fixtureMode === 'duplicate' ? 2 : 1, success: fixtureMode === 'duplicate' ? 2 : 1 },
      ])
      expect(evaluationMetrics(fillAssessment(state, 3, 5)).every(metric => metric.success === 0)).toBe(true)
      expect(responseTables(completed).wave3.some(row => row.status === 'no_output')).toBe(fixtureMode === 'abstention')
    })
  }

  it('checks frozen proposals and pair candidates for every room', () => {
    for (const room of rooms) {
      const pair = cohortManifest(seed).find(item => item.room === room.id && item.cohort === 'test-a')!
      const paired = pairTasks(room, pair, seed)
      const evaluated = evaluationTasks(room, pair, seed, 'duplicate', '2026-12-15T00:00:00.000Z')
      const candidates = paired.flatMap(task => task.candidates)
      expect(candidates).toHaveLength(8)
      expect(candidates.every(candidate => feasible(room, candidate.layout))).toBe(true)
      expect(new Set(candidates.map(candidate => candidate.id)).size).toBe(8)
      expect(evaluated.every(task => task.anonymous.every(candidate => !candidates.some(item => item.id === candidate.id)))).toBe(true)
    }
  })
})

describe('assignment and session integrity', () => {
  it('has 120 people and 75 distinct edges, with 30 repeated development people only in Test A', () => {
    const manifest = cohortManifest(seed)
    const members = manifest.flatMap(pair => pair.members)
    expect(manifest).toHaveLength(75)
    expect(new Set(manifest.map(pair => pair.edge)).size).toBe(75)
    expect(new Set(members.map(member => member.id)).size).toBe(120)
    expect(members.filter(member => member.repeated)).toHaveLength(30)
    for (const member of members.filter(member => member.repeated)) {
      expect(member.cohort).toBe('test-a')
      expect(members.find(other => other.id === member.id && other.cohort === 'development')?.room).toBe(member.room)
    }
    expect(manifest.every(pair => pair.members[0].role !== pair.members[1].role)).toBe(true)
    expect(manifest.filter(pair => isHeldOut(pair.cohort))).toHaveLength(35)
    for (const room of rooms) {
      const subset = members.filter(person => person.room === room.id && person.cohort === 'development').slice(0, 6)
      expect(new Set(subset.map(person => contextOrder(seed, person).join(''))).size).toBe(6)
    }
  })

  it('requires both Test B support sets and excludes all support labels from fitting', () => {
    let state = fillSolo(example('kitchen', 'test-b'))
    const pairId = state.assignedPair.id
    expect(() => step(state, { type: 'pair_start', pairId })).toThrow('Both Test B')
    state = step(state, { type: 'support_open' })
    state = fillContext(state, 'B')
    state = step(state, { type: 'pair_start', pairId })
    expect(state.contextOrder).toEqual(['A'])
    for (const solo of [...state.solo, ...state.partnerSupport]) {
      expect([Number(Boolean(solo.q1LockedAt)), Object.keys(solo.q2Ratings).length, Object.keys(solo.q3Ratings).length])
        .toEqual([testBSupport.Q1, testBSupport.Q2, testBSupport.Q3])
    }
    expect(fitExport(state).q3).toEqual([])
    expect(fitExport(state).q2).toEqual([])
    expect(verifySession(state)).toEqual(state)
  })

  it('round-trips ordered events and blocks tampering and premature sealed exports', () => {
    const fixture = completeFixture()
    const roundTrip = verifySession(JSON.parse(JSON.stringify(fixture)))
    expect(roundTrip).toEqual(fixture)
    expect(roundTrip.events.map(event => event.index)).toEqual(roundTrip.events.map((_, index) => index + 1))
    expect(roundTrip.solo[0].openedAt).toBeTruthy()
    expect(roundTrip.paired[0].joint?.origin).toBe('constructed')
    expect(assessmentExport(roundTrip).tables.q4.length).toBeGreaterThan(0)
    expect(sessionJsonSchema.$schema).toContain('2020-12')
    expect(() => assessmentExport(example())).toThrow('sealed responses')
    const changed = structuredClone(roundTrip)
    changed.solo[0].q3!.candidates.reverse()
    expect(() => verifySession(changed)).toThrow('disagree')
  })
})

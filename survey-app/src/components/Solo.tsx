import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp } from 'lucide-react'
import { decodeCandidate, singleMove } from '../domain/candidates'
import type { Cell } from '../domain/candidates'
import { activity, contextText, feasible } from '../domain/rooms'
import type { Context, Layout, Room } from '../domain/rooms'
import type { Command, Rating, Score, Session } from '../domain/session'
import { Confirm, RatingScale, StepHeading } from './common'
import { LayoutEditor, Scene } from './Scene'
import { questions } from './prompts'

export type Send = (...commands: Command[]) => boolean
type SoloEntry = Session['solo'][number]
type Props = { session: Session; solo: SoloEntry; room: Room; send: Send; busy: boolean }

export function SoloFlow(props: Props) {
  const { session, solo, room, send, busy } = props
  const stage = !solo.q1LockedAt ? 'Q1' : !solo.q2LockedAt ? 'Q2' : 'Q3'
  const title = { Q1: 'Arrange the room', Q2: 'Rate one change at a time', Q3: 'Review complete arrangements' }[stage]
  const split = session.participant.cohort === 'test-b'
  return <>
    <StepHeading label={`Wave 1 · ${stage} · Situation ${solo.context} · ${session.solo.length} of ${session.contextOrder.length}`} title={title}>
      <p>{contextText(room, solo.context, session.participant.role)}</p>
      {stage === 'Q1' && <p>{questions.preferred}</p>}
      {split && <p className="note">In this assignment you’ll place all five objects, rate four moves and review two complete arrangements.</p>}
    </StepHeading>
    {stage === 'Q1' && <>
      <LayoutEditor room={room} layout={solo.layout} onPlace={(objectId, destinationId, input) =>
        send({ type: 'q1_place', context: solo.context, objectId, destinationId, input })}
        onRemove={objectId => send({ type: 'q1_remove', context: solo.context, objectId })} />
      <div className="footer-actions">
        {session.data_kind === 'demo_fixture' && !Object.keys(solo.layout).length && <button className="button secondary" disabled={busy}
          onClick={() => {
            const layout = decodeCandidate(room, session.bank.references[1]).layout
            send(...room.objects.map(object => ({
              type: 'q1_place' as const, context: solo.context, objectId: object.id, destinationId: layout[object.id], input: 'fixture' as const,
            })))
          }}>Use a labeled fixture layout</button>}
        <Confirm label="Lock preferred arrangement" title="Lock your preferred arrangement?"
          description="Your five placements will become the baseline for this context’s single-move previews."
          disabled={busy || !feasible(room, solo.layout)} onConfirm={() => send({ type: 'q1_lock', context: solo.context })} />
      </div>
    </>}
    {stage === 'Q2' && <SingleMove {...props} />}
    {stage === 'Q3' && <WholeLayouts {...props} />}
  </>
}

export function MoveGrid({ room, context, activityName, layout, cells, ratings, readOnly, onRate }: {
  room: Room; context: Context; activityName: string; layout: Layout; cells: readonly Cell[]; ratings: Record<string, Rating>
  readOnly: boolean; onRate?: (id: string, value: Score | 'skipped') => boolean
}) {
  const [selected, setSelected] = useState<Cell | null>(() => onRate ? null : cells.find(cell => cell.kind === 'rated_cell') ?? null)
  const heading = useRef<HTMLHeadingElement>(null)
  const gridButtons = useRef(new Map<string, HTMLButtonElement>())
  const required = cells.filter(cell => cell.kind === 'rated_cell')
  const missing = required.filter(cell => ratings[cell.id]?.status !== 'rated')
  const activeRating = selected ? ratings[selected.id] : undefined
  const proposed = useMemo(() => selected ? singleMove(layout, selected) : layout, [layout, selected])
  const moved = room.objects.find(object => object.id === selected?.objectId)
  const originalId = selected ? layout[selected.objectId] : undefined
  const from = room.destinations.find(destination => destination.id === originalId)
  const to = room.destinations.find(destination => destination.id === selected?.destinationId)
  const focusDetails = Boolean(onRate)
  useEffect(() => {
    if (selected && focusDetails) heading.current?.focus()
  }, [selected, focusDetails])
  function returnToGrid() {
    const target = selected?.id
    setSelected(null)
    requestAnimationFrame(() => { if (target) gridButtons.current.get(target)?.focus() })
  }
  function record(value: Score | 'skipped') {
    if (selected && onRate?.(selected.id, value)) returnToGrid()
  }
  return <div className="q2-panel" data-context={context}>
    <p className="instruction">Select a cell to compare your preferred arrangement with a proposed change. Only one object moves.</p>
    <section className="panel grid-panel" aria-label="Object by destination rating grid">
      <div className="panel-top"><h2>Single-move grid</h2><p aria-live="polite">{required.length - missing.length} of {required.length} rated</p></div>
      <table className="move-grid">
        <thead><tr><th scope="col">Object</th>{room.destinations.map(destination => <th key={destination.id} scope="col">{destination.name}</th>)}</tr></thead>
        <tbody>{room.objects.map(object => <tr key={object.id}><th scope="row">{object.name}</th>
          {cells.filter(cell => cell.objectId === object.id).map(cell => {
            const rating = ratings[cell.id]
            const destination = room.destinations.find(item => item.id === cell.destinationId)!
            return <td key={cell.id}>
              {cell.kind === 'rated_cell' ?
                <button type="button" ref={element => {
                  if (element) gridButtons.current.set(cell.id, element)
                  else gridButtons.current.delete(cell.id)
                }} className="grid-cell" data-state={rating?.status ?? 'absent'} aria-pressed={selected?.id === cell.id}
                  aria-label={`Move ${object.name} to ${destination.name}${rating?.status === 'rated' ? `, rated ${rating.value}` : ''}`}
                  onClick={() => setSelected(cell)}>
                  {rating?.status === 'rated' ? rating.value : rating?.status === 'skipped' ? 'Later' : '—'}
                </button>
                : <span className="grid-unavailable" data-state={cell.kind}>
                  {cell.kind === 'original' ? 'Original' : cell.kind === 'impossible' ? 'N/A' : '—'}
                </span>}
            </td>
          })}
        </tr>)}</tbody>
      </table>
      <p className="legend"><CircleHelp size={15} /> N/A marks a move that does not fit. These moves need no rating.</p>
    </section>
    <section className="preview" aria-label="Full arrangement comparison">
      <h2 tabIndex={-1} ref={heading}>{selected ? `Move ${moved?.name} to ${to?.name}` : 'Your preferred arrangement'}</h2>
      {selected && <p className="move-key">Only {moved?.name.toLowerCase()} moves, from {from?.name.toLowerCase()} to {to?.name.toLowerCase()}. Everything else stays in place.</p>}
      <div className={selected ? 'scene-comparison' : undefined}>
        <Scene room={room} layout={layout} moved={selected?.objectId} marked={originalId} caption="Original arrangement" />
        {selected && <Scene room={room} layout={proposed} moved={selected.objectId} marked={selected.destinationId} caption="Proposed arrangement" />}
      </div>
      {selected && <div className="rating-panel">
        <RatingScale label={`How acceptable is the proposed arrangement for ${activityName}?`} disabled={readOnly}
          value={activeRating?.status === 'rated' ? activeRating.value : undefined} onRate={record} />
        {onRate && <button className="button text-button" disabled={readOnly} onClick={() => record('skipped')}>Return and rate later</button>}
        <button className="button text-button" onClick={returnToGrid}>Close preview</button>
      </div>}
    </section>
  </div>
}

function SingleMove({ session, solo, room, send, busy }: Props) {
  const missing = solo.q2Cells.filter(cell => cell.kind === 'rated_cell' && solo.q2Ratings[cell.id]?.status !== 'rated')
  return <>
    <MoveGrid room={room} context={solo.context} activityName={activity(room, solo.context, session.participant.role)}
      layout={solo.layout} cells={solo.q2Cells} ratings={solo.q2Ratings} readOnly={busy}
      onRate={(target, value) => send({ type: 'q2_rate', context: solo.context, target, value })} />
    <div className="footer-actions">
      {session.data_kind === 'demo_fixture' && missing.length > 0 && <button className="button secondary"
        disabled={busy} onClick={() => send(...missing.map(cell => ({
          type: 'q2_rate' as const, context: solo.context, target: cell.id, value: 3 as const,
        })))}>Fill remaining cells with fixture ratings</button>}
      <Confirm label="Lock single-move ratings" title="Lock these ratings?"
        description="Your ratings will be locked. Next you’ll review different complete arrangements."
        disabled={busy || missing.length > 0} onConfirm={() => send({ type: 'q2_lock', context: solo.context })} />
    </div>
  </>
}

function WholeLayouts({ session, solo, room, send, busy }: Props) {
  const plan = solo.q3!
  const [position, setPosition] = useState(() => Math.max(0, plan.candidates.findIndex(candidate => !solo.q3Ratings[candidate.id])))
  const stimulus = plan.candidates[position]
  const missing = plan.candidates.filter(candidate => !solo.q3Ratings[candidate.id])
  const counter = useRef<HTMLHeadingElement>(null)
  function navigate(index: number) {
    setPosition(index)
    counter.current?.focus()
  }
  return <>
    <p className="instruction">{questions.whole(activity(room, solo.context, session.participant.role))}</p>
    {stimulus && <section className="review-layout">
      <div className="panel-top"><h2 ref={counter} tabIndex={-1}>Arrangement {position + 1} of {plan.candidates.length}</h2>
        <p aria-live="polite">{plan.candidates.length - missing.length} rated</p></div>
      <Scene room={room} layout={stimulus.layout} />
      <RatingScale disabled={busy} value={solo.q3Ratings[stimulus.id]?.value} onRate={value =>
        send({ type: 'q3_rate', context: solo.context, target: stimulus.id, value })} />
      <div className="review-nav">
        <button className="button secondary" disabled={position === 0} onClick={() => navigate(position - 1)}><ArrowLeft size={17} /> Previous</button>
        <div className="review-dots" aria-hidden="true">{plan.candidates.map((candidate, index) =>
          <span key={candidate.id} data-current={index === position} data-rated={Boolean(solo.q3Ratings[candidate.id])}>
            {solo.q3Ratings[candidate.id] ? <Check size={12} /> : index + 1}
          </span>)}</div>
        <button className="button secondary" disabled={position === plan.candidates.length - 1} onClick={() => navigate(position + 1)}>Next <ArrowRight size={17} /></button>
      </div>
    </section>}
    <div className="footer-actions">
      {session.data_kind === 'demo_fixture' && missing.length > 0 && <button className="button secondary"
        disabled={busy} onClick={() => send(...missing.map(candidate => ({
          type: 'q3_rate' as const, context: solo.context, target: candidate.id, value: 4 as const,
        })))}>Fill remaining layouts with fixture ratings</button>}
      <Confirm label="Lock whole-layout ratings" title="Finish this context?"
        description="These ratings will be locked. Continue to the next assigned activity or to your individual summary."
        disabled={busy || missing.length > 0} onConfirm={() => send({ type: 'q3_lock', context: solo.context })} />
    </div>
  </>
}

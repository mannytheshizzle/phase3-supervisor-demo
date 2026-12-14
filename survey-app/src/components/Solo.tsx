import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp } from 'lucide-react'
import { decodeCandidate, singleMove } from '../domain/candidates'
import type { Cell } from '../domain/candidates'
import { activity, contextText, feasible } from '../domain/rooms'
import type { Room } from '../domain/rooms'
import type { Command, Score, Session } from '../domain/session'
import { Confirm, RatingScale, StepHeading } from './common'
import { LayoutEditor, Scene } from './Scene'

export type Send = (...commands: Command[]) => boolean
type SoloEntry = Session['solo'][number]
type Props = { session: Session; solo: SoloEntry; room: Room; send: Send; busy: boolean }

export function SoloFlow(props: Props) {
  const { session, solo, room, send, busy } = props
  const stage = !solo.q1LockedAt ? 'Q1' : !solo.q2LockedAt ? 'Q2' : 'Q3'
  const title = { Q1: 'Arrange the room', Q2: 'Rate one change at a time', Q3: 'Review complete arrangements' }[stage]
  const split = session.participant.cohort === 'test-b'
  return <>
    <StepHeading label={`Wave 1 · ${stage} · Context ${solo.context} · ${session.solo.length} of ${session.contextOrder.length}`} title={title}>
      <p>{contextText(room, solo.context, session.participant.role)}</p>
      {stage === 'Q1' && <p>Arrange all five objects as you would prefer them for this activity.</p>}
      {split && <p className="note">Test B support · one arrangement, four single-move ratings and two whole-layout ratings.</p>}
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

function SingleMove({ session, solo, room, send, busy }: Props) {
  const [selected, setSelected] = useState<Cell | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const gridButtons = useRef(new Map<string, HTMLButtonElement>())
  const required = solo.q2Cells.filter(cell => cell.kind === 'rated_cell')
  const missing = required.filter(cell => solo.q2Ratings[cell.id]?.status !== 'rated')
  const activeRating = selected ? solo.q2Ratings[selected.id] : undefined
  const preview = useMemo(() => selected ? singleMove(solo.layout, selected) : solo.layout, [solo.layout, selected])
  const moved = room.objects.find(object => object.id === selected?.objectId)
  const from = room.destinations.find(destination => destination.id === (selected && solo.layout[selected.objectId]))
  const to = room.destinations.find(destination => destination.id === selected?.destinationId)
  useEffect(() => { if (selected) heading.current?.focus() }, [selected])
  function returnToGrid() {
    const target = selected?.id
    setSelected(null)
    requestAnimationFrame(() => { if (target) gridButtons.current.get(target)?.focus() })
  }
  function record(value: Score | 'skipped') {
    if (selected && send({ type: 'q2_rate', context: solo.context, target: selected.id, value })) returnToGrid()
  }
  return <>
    <p className="instruction">Choose a cell to preview the entire room with that one object moved. Rate how acceptable that change would be for {activity(room, solo.context, session.participant.role)}.</p>
    <div className="split-panel">
      <section className="panel grid-panel" aria-label="Object by destination rating grid">
        <div className="panel-top"><h2>Single-move grid</h2><p aria-live="polite">{required.length - missing.length} of {required.length} rated</p></div>
        <table className="move-grid">
          <thead><tr><th scope="col">Object</th>{room.destinations.map(destination => <th key={destination.id} scope="col">{destination.name}</th>)}</tr></thead>
          <tbody>{room.objects.map(object => <tr key={object.id}><th scope="row">{object.name}</th>
            {solo.q2Cells.filter(cell => cell.objectId === object.id).map(cell => {
              const rating = solo.q2Ratings[cell.id]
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
                    {cell.kind === 'original' ? 'Original' : cell.kind === 'impossible' ? 'N/A' : 'Outside support'}
                  </span>}
              </td>
            })}
          </tr>)}</tbody>
        </table>
        <p className="legend"><CircleHelp size={15} /> N/A means the full one-move arrangement exceeds the configured space.</p>
      </section>
      <section className="preview" aria-label="Full arrangement preview">
        <h2 tabIndex={-1} ref={heading}>{selected ? `Move ${moved?.name} to ${to?.name}` : 'Your preferred arrangement'}</h2>
        <Scene room={room} layout={preview} moved={selected?.objectId} original={from?.name} />
        {selected && <div className="rating-panel">
          <RatingScale disabled={busy} value={activeRating?.status === 'rated' ? activeRating.value : undefined}
            onRate={record} />
          <button className="button text-button" disabled={busy} onClick={() => record('skipped')}>Return and rate later</button>
          <button className="button text-button" onClick={returnToGrid}>Close preview</button>
        </div>}
      </section>
    </div>
    <div className="footer-actions">
      {session.data_kind === 'demo_fixture' && missing.length > 0 && <button className="button secondary"
        disabled={busy} onClick={() => {
          if (send(...missing.map(cell => ({ type: 'q2_rate' as const, context: solo.context, target: cell.id, value: 3 as const })))) {
            if (selected) returnToGrid()
          }
        }}>Fill remaining cells with fixture ratings</button>}
      <Confirm label="Lock single-move ratings" title="Lock these ratings?"
        description="Your single-move ratings for this context will be saved and locked."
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
    <p className="instruction">Imagine the robot arranged the room like this. How acceptable would the entire arrangement be for {activity(room, solo.context, session.participant.role)}?</p>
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
        description="Your whole-layout ratings for this context will be saved and locked."
        disabled={busy || missing.length > 0} onConfirm={() => send({ type: 'q3_lock', context: solo.context })} />
    </div>
  </>
}

import { useState } from 'react'
import { ArrowLeft, ArrowRight, LockKeyhole, UserRound, UsersRound } from 'lucide-react'
import { counterpart } from '../domain/cohorts'
import type { Pair } from '../domain/cohorts'
import { feasible, layoutId, people } from '../domain/rooms'
import type { Layout, Person, Room } from '../domain/rooms'
import { Reason, assessmentView, pairView } from '../domain/session'
import type { PrivateChoice, Score, Session } from '../domain/session'
import type { z } from 'zod'
import { Confirm, RatingScale, StepHeading } from './common'
import { LayoutEditor, Scene } from './Scene'
import type { Send } from './Solo'

export function Handoff({ pair, actor, switchTo }: {
  pair: Pair; actor: Person | null; switchTo: (person: Person) => void
}) {
  return <section className="handoff" aria-label="Facilitator handoff">
    <div><UsersRound size={19} /><span><strong>Facilitator mode · {pair.id}</strong>
      <small>Use one browser and hand the screen over between people. Each role needs its own answers.</small></span></div>
    <div className="switch">{people.map(person => <button className="button secondary" type="button" key={person}
      aria-pressed={actor === person} onClick={() => switchTo(person)}><UserRound size={16} /> Act as Person {person}</button>)}</div>
  </section>
}

type PairProps = {
  room: Room; pair: Pair; actor: Person; position: number; send: Send; busy: boolean
}

export function PairFlow({ entry, ...props }: PairProps & { entry: Session['paired'][number] }) {
  const { room, pair, actor, position, busy, send } = props
  const view = pairView(entry, actor)
  const taskId = view.task.id
  const taskLabel = `Wave 2 · Shared task ${position} of 2`
  const rolePrompt = <p>{view.task.statement} Your role is {room.activities[counterpart(pair, actor).role]}.</p>
  if (view.joint?.origin === 'no_agreement') return null
  if (view.joint) {
    return <>
      <StepHeading label={`${taskLabel} · Q4d`} title="Privately endorse the final arrangement">{rolePrompt}
        <p>How acceptable is the exact arrangement agreed in the discussion for you personally?</p>
      </StepHeading>
      <Scene room={room} layout={view.joint.final.layout} />
      {view.endorsed ? <Wait>Person {actor}’s endorsement is locked. Hand over the screen for the other person’s endorsement.</Wait>
        : <Endorse busy={busy} actor={actor} onConfirm={value => send({ type: 'q4_endorse', task: taskId, actor, value })} />}
    </>
  }
  if (view.bothLocked) return <JointDecision {...props} task={view.task} label={taskLabel} rolePrompt={rolePrompt} />
  if (view.own.choice) return <>
    <StepHeading label={`${taskLabel} · Q4b`} title="Your private choice is locked">{rolePrompt}</StepHeading>
    <Wait>Hand over the screen. The discussion opens once both people have locked their private choices.</Wait>
  </>
  return <PrivateReview {...props} view={view} label={taskLabel} rolePrompt={rolePrompt} />
}

function Wait({ children }: { children: React.ReactNode }) {
  return <p className="wait"><LockKeyhole size={20} />{children}</p>
}

const options = ['A', 'B', 'C', 'D'] as const
function PrivateReview({
  view, room, actor, send, busy, label, rolePrompt,
}: PairProps & { view: ReturnType<typeof pairView>; label: string; rolePrompt: React.ReactNode }) {
  const [position, setPosition] = useState(() => Math.max(0, view.task.candidates.findIndex(item => !view.own.ratings[item.id])))
  const [choice, setChoice] = useState<z.infer<typeof PrivateChoice>['option'] | null>(null)
  const [choosing, setChoosing] = useState(false)
  const candidate = view.task.candidates[position]
  const count = Object.keys(view.own.ratings).length
  const task = view.task.id
  return <>
    <StepHeading label={`${label} · ${choosing ? 'Q4b' : 'Q4a'} · Person ${actor}`}
      title={choosing ? 'Choose privately before discussion' : 'Rate the four shared layouts privately'}>{rolePrompt}
      <p>{choosing ? 'Which candidate would you prefer? You may select None.' : 'How acceptable would this complete arrangement be for your role?'}</p>
    </StepHeading>
    <section className="review-layout">
      <div className="panel-top"><h2>Candidate {options[position]}</h2><p>{count} of 4 rated</p></div>
      <Scene room={room} layout={candidate.layout} />
      {!choosing && <RatingScale disabled={busy} value={view.own.ratings[candidate.id]?.value}
        onRate={value => send({ type: 'q4_rate', task, actor, target: candidate.id, value })} />}
      <div className="candidate-tabs" role="group" aria-label="Preview candidate">
        {options.map((option, index) => <button type="button" key={option} className="button secondary" aria-pressed={position === index}
          aria-label={`Preview candidate ${option}`} onClick={() => setPosition(index)}>{option}</button>)}
      </div>
      {choosing && <fieldset className="choice-field">
        <legend>Your private choice</legend>
        <div className="choice-options">{[...options, 'none' as const].map((option, index) => <label key={option}>
          <input type="radio" name="private-choice" value={option} checked={choice === option}
            onChange={() => { setChoice(option); if (index < options.length) setPosition(index) }} />
          <span>{option === 'none' ? 'None' : `Candidate ${option}`}</span>
        </label>)}</div>
      </fieldset>}
    </section>
    <div className="footer-actions">
      {choosing ? <>
        <button className="button secondary" onClick={() => setChoosing(false)}><ArrowLeft size={17} /> Back to your ratings</button>
        <Confirm label="Lock private choice and ratings" title="Lock your private submission?"
          description="Your ratings and choice are saved separately. Discussion opens when both people have submitted."
          disabled={!choice || busy} onConfirm={() => { if (choice) send({ type: 'q4_choice', task, actor, option: choice }) }} />
      </> : <button className="button primary" disabled={count !== 4 || busy} onClick={() => {
        setChoosing(true)
        requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-screen-heading]')?.focus())
      }}>Continue to private choice <ArrowRight size={17} /></button>}
    </div>
  </>
}

const reasons: Record<z.infer<typeof Reason>, string> = {
  supports_both: 'Supports both activities', leaves_shared_space: 'Leaves space on the shared surface',
  easy_to_reach: 'Keeps needed items within reach', compromise: 'A workable compromise', other: 'Another reason discussed together',
}

function JointDecision({ task, room, actor, send, busy, label, rolePrompt }: PairProps & {
  task: Session['paired'][number]['task']; label: string; rolePrompt: React.ReactNode
}) {
  const [origin, setOrigin] = useState<'candidate' | 'constructed' | 'no_agreement'>('candidate')
  const [selected, setSelected] = useState(0)
  const [layout, setLayout] = useState<Layout>({})
  const [reason, setReason] = useState<z.infer<typeof Reason> | ''>('')
  const [affirmed, setAffirmed] = useState(false)
  const match = task.candidates.some(candidate => candidate.id === layoutId(room, layout))
  const ready = origin === 'no_agreement' || Boolean(reason && affirmed &&
    (origin === 'candidate' || (feasible(room, layout) && !match)))
  return <>
    <StepHeading label={`${label} · Q4c`} title="Discuss and decide together">{rolePrompt}
      <p>Both private submissions are locked. Discuss the options together and record what you actually decide.</p>
    </StepHeading>
    <div className="candidate-tabs" role="group" aria-label="Joint outcome type">
      {([['candidate', 'Select a candidate'], ['constructed', 'Construct a new layout'], ['no_agreement', 'No agreement']] as const)
        .map(([option, text]) => <button key={option} className="button secondary" aria-pressed={origin === option}
          onClick={() => { setOrigin(option); setAffirmed(false) }}>{text}</button>)}
    </div>
    {origin === 'candidate' && <div className="review-layout">
      <div className="candidate-tabs" role="group" aria-label="Choose joint candidate">
        {options.map((option, index) => <button key={option} className="button secondary" aria-pressed={selected === index}
          onClick={() => { setSelected(index); setAffirmed(false) }}>Candidate {option}</button>)}
      </div>
      <Scene room={room} layout={task.candidates[selected].layout} />
    </div>}
    {origin === 'constructed' && <>
      <LayoutEditor room={room} layout={layout} onPlace={(objectId, destinationId) => {
        setLayout({ ...layout, [objectId]: destinationId }); setAffirmed(false)
      }} onRemove={objectId => {
        const next = { ...layout }
        delete next[objectId]
        setLayout(next)
        setAffirmed(false)
      }} />
      {match && <p className="note">This arrangement matches a listed candidate. Select it as a candidate or make a further change.</p>}
    </>}
    {origin === 'no_agreement' ? <p className="note">Record this when the two people do not reach a joint decision. This task will end with no endorsement questions.</p>
      : <div className="panel decision-fields">
        <label>Why did you choose this option?
          <select value={reason} onChange={event => setReason(Reason.safeParse(event.target.value).data ?? '')}>
            <option value="">Choose a reason</option>{Reason.options.map(option => <option key={option} value={option}>{reasons[option]}</option>)}
          </select>
        </label>
        <label className="checkbox"><input type="checkbox" checked={affirmed} onChange={event => setAffirmed(event.target.checked)} />
          Both people agreed to record this layout as their collective choice.
        </label>
      </div>}
    <div className="footer-actions">
      <Confirm label={origin === 'no_agreement' ? 'Record no agreement' : 'Lock collective decision'}
        title={origin === 'no_agreement' ? 'Submit no agreement?' : 'Lock the agreed layout?'}
        description={origin === 'no_agreement' ? 'The task will record a genuine no-agreement outcome.' : 'The same final layout will be shown to both people for their independent endorsements.'}
        disabled={busy || !ready} onConfirm={() => {
          if (origin === 'no_agreement') send({ type: 'q4_joint', task: task.id, actor, outcome: { origin } })
          else if (reason) send({ type: 'q4_joint', task: task.id, actor,
            outcome: { origin, reason, layout: origin === 'candidate' ? task.candidates[selected].layout : layout } })
        }} />
    </div>
  </>
}

function Endorse({ busy, actor, onConfirm }: { busy: boolean; actor: Person; onConfirm: (value: Score) => void }) {
  const [value, setValue] = useState<Score>()
  return <>
    <RatingScale label={`Person ${actor}’s endorsement`} value={value} onRate={setValue} disabled={busy} />
    <div className="footer-actions"><Confirm label="Lock private endorsement" title="Lock your endorsement?"
      description="Your own acceptance rating is recorded separately from the collective decision."
      disabled={!value || busy} onConfirm={() => { if (value) onConfirm(value) }} /></div>
  </>
}

export function Evaluation({ entry, room, pair, actor, position, send, busy }: PairProps & {
  entry: Session['assessment'][number]
}) {
  const view = assessmentView(entry, actor)
  const [cursor, setCursor] = useState(() => Math.max(0, view.proposals.findIndex(item => !view.ratings[item.alias])))
  const proposal = view.proposals[cursor]
  return <>
    <StepHeading label={`Wave 3 · Held-out task ${position} of 2 · Person ${actor}`} title="Review anonymous proposed layouts">
      <p>{view.statement} Your role is {room.activities[counterpart(pair, actor).role]}.</p>
      <p className="note">Illustrative proposals were prepared and locked before feedback. Rate each independently for your role.</p>
    </StepHeading>
    {view.locked ? <Wait>Person {actor}’s assessment is locked. Hand over the screen for the other review.</Wait> : <>
      {proposal ? <section className="review-layout">
        <div className="panel-top"><h2>Proposal {proposal.alias}</h2><p>{cursor + 1} of {view.proposals.length} shown</p></div>
        <Scene room={room} layout={proposal.layout} />
        <RatingScale disabled={busy} value={view.ratings[proposal.alias]?.value} onRate={value =>
          send({ type: 'evaluation_rate', task: view.id, actor, target: proposal.alias, value })} />
        {view.proposals.length > 1 && <div className="candidate-tabs" role="group" aria-label="Review proposal">
          {view.proposals.map((item, index) => <button className="button secondary" aria-pressed={index === cursor} key={item.alias}
            onClick={() => setCursor(index)}>Show proposal {item.alias}</button>)}</div>}
      </section> : <p className="note">There are no proposals to rate for this task.</p>}
      <div className="footer-actions"><Confirm label="Lock independent review" title="Lock your independent assessment?"
        description="Your answers are saved for this exact set of anonymous proposals."
        disabled={busy || view.proposals.some(item => !view.ratings[item.alias])}
        onConfirm={() => send({ type: 'evaluation_lock', task: view.id, actor })} /></div>
    </>}
  </>
}

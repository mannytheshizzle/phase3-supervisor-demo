import { ArrowLeft, ArrowRight, Eye, House, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { releaseId } from '../buildInfo'
import { counterpart } from '../domain/cohorts'
import { previewPair, previewSolo } from '../domain/preview'
import { activity, Context, contextText, Person, RoomId, roomById, rooms } from '../domain/rooms'
import type { Candidate, Layout } from '../domain/rooms'
import type { Score } from '../domain/session'
import { FixtureMode } from '../domain/tasks'
import { RatingScale, scale, StepHeading } from './common'
import { questions } from './prompts'
import { LayoutEditor, Scene } from './Scene'
import { MoveGrid } from './Solo'

const stages = [
  ['Q1', 'Arrange the room'], ['Q2', 'Rate one change at a time'],
  ['Q3', 'Review complete arrangements'], ['Q4a', 'Rate the four shared layouts privately'],
  ['Q4b', 'Choose privately before discussion'], ['Q4c', 'Discuss and decide together'],
  ['Q4d', 'Privately endorse the final arrangement'], ['Wave 3', 'Review anonymous proposed layouts'],
] as const
const samplePairRatings: Record<Person, readonly Score[]> = { A: [4, 5, 4, 2], B: [5, 2, 3, 3] }
const sampleChoices: Record<Person, string> = { A: 'B', B: 'A' }
const sampleEndorsements: Record<Person, Score> = { A: 4, B: 3 }
const candidateLabels = ['A', 'B', 'C', 'D']

export function SupervisorPreview() {
  const [stageIndex, setStage] = useState(0)
  const [roomId, setRoom] = useState<RoomId>('study')
  const [context, setContext] = useState<Context>('A')
  const [actor, setActor] = useState<Person>('A')
  const [task, setTask] = useState(0)
  const [fixture, setFixture] = useState<FixtureMode>('duplicate')
  const room = roomById(roomId)
  const [stage, title] = stages[stageIndex]
  const isSolo = stageIndex < 3
  const solo = useMemo(() => previewSolo(room, context), [room, context])
  const pairData = useMemo(() => previewPair(room, task, fixture), [room, task, fixture])
  const personalActivity = activity(room, context, solo.role)
  const focusTitle = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-screen-heading]')?.focus())
  const navigate = (index: number) => { setStage(index); focusTitle() }
  const key = [stage, roomId, context, actor, task, fixture].join('/')
  const scenario = isSolo ? contextText(room, context, solo.role)
    : `${stage === 'Wave 3' ? pairData.evaluation.statement : pairData.shared.statement} Your role is ${room.activities[counterpart(pairData.pair, actor).role]}.`
  return <>
    <a className="skip" href="#main">Skip to preview</a>
    <div className="demo-band preview-band"><Eye size={16} /> Supervisor Preview — Demonstration Only</div>
    <header className="site-header"><div className="header-inner">
      <div className="brand"><span className="brand-mark"><House size={23} /></span><span><strong>Shared Spaces</strong><small>Phase 3 survey</small></span></div>
      <a className="button top-button" href={location.pathname}><X size={17} /> Exit Preview</a>
    </div></header>
    <main id="main" className="content">
      <section className="panel preview-tools" aria-label="Supervisor preview controls">
        <nav className="stage-nav" aria-label="Question stages">
          {stages.map(([question], index) => <button type="button" className="button secondary" key={question}
            aria-current={index === stageIndex ? 'step' : undefined} aria-pressed={index === stageIndex}
            onClick={() => navigate(index)}>{question}</button>)}
        </nav>
        <div className="preview-selectors">
          <label>Room<select value={roomId} onChange={event => setRoom(RoomId.parse(event.target.value))}>
            {rooms.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
          {isSolo ? <label>Activity context<select value={context} onChange={event => setContext(Context.parse(event.target.value))}>
            <option value="A">A · {room.activities[0]} alone</option>
            <option value="B">B · {room.activities[1]} alone</option>
            <option value="C">C · Sharing the {room.sharedSurface}</option>
          </select></label> : <>
            <label>Whose view?<select value={actor} onChange={event => setActor(Person.parse(event.target.value))}>
              <option value="A">Person A</option><option value="B">Person B</option>
            </select></label>
            <label>Shared task<select value={task} onChange={event => setTask(Number(event.target.value))}>
              <option value="0">Task 1</option><option value="1">Task 2</option>
            </select></label>
            {stage === 'Wave 3' && task === 1 && <label>Example outputs
              <select value={fixture} onChange={event => setFixture(FixtureMode.parse(event.target.value))}>
                <option value="duplicate">Identical proposals</option><option value="abstention">One method abstains</option>
              </select></label>}
          </>}
        </div>
        <p>Examples are filled in. Use the stage controls to jump anywhere. Practice edits stay in this preview.</p>
        <div className="preview-actions">
          <button className="button secondary" disabled={stageIndex === 0} onClick={() => navigate(stageIndex - 1)}>
            <ArrowLeft size={17} /> Previous stage</button>
          <button className="button primary" disabled={stageIndex === stages.length - 1} onClick={() => navigate(stageIndex + 1)}>
            Next stage <ArrowRight size={17} /></button>
        </div>
      </section>
      <StepHeading label={`${room.name} · ${stage} · ${isSolo ? `Situation ${context}` : `Shared task ${task + 1} · Person ${actor}`}`} title={title}>
        <p>{scenario}</p>
        {stage === 'Q1' && <p>{questions.preferred}</p>}
        {stage === 'Q3' && <p>{questions.whole(personalActivity)}</p>}
        {stage === 'Q4a' && <p>{questions.privateRating}</p>}
        {stage === 'Q4b' && <p>{questions.privateChoice}</p>}
        {stage === 'Q4c' && <p>{questions.joint}</p>}
        {stage === 'Q4d' && <p>{questions.endorsement}</p>}
        {stage === 'Wave 3' && <p>These proposals are illustrative examples. {questions.evaluation}</p>}
      </StepHeading>
      {stage === 'Q1' && <PracticeLayout key={key} room={room} layout={solo.layout} />}
      {stage === 'Q2' && <MoveGrid key={key} room={room} context={context} activityName={personalActivity}
        layout={solo.layout} cells={solo.cells} ratings={solo.ratings} readOnly />}
      {stage === 'Q3' && <ExampleCards key={key} room={room}
        cards={solo.alternatives.map((item, index) => ({ ...item, label: `Arrangement ${index + 1}` }))} />}
      {(stage === 'Q4a' || stage === 'Q4b' || stage === 'Q4c') && <>
        <ExampleCards key={key} room={room} startAt={stage === 'Q4c' && pairData.agreed ? 2 : 0}
          cards={pairData.shared.candidates.map((item, index) => ({
            ...item, label: `Candidate ${candidateLabels[index]}`, score: stage === 'Q4a' ? samplePairRatings[actor][index] : undefined,
          }))} />
        {stage === 'Q4b' && <p className="preview-answer">Example private choice for Person {actor} · Candidate {sampleChoices[actor]}. None is also available.</p>}
        {stage === 'Q4c' && <JointExample room={room} agreed={pairData.agreed} />}
      </>}
      {stage === 'Q4d' && (pairData.agreed ? <section className="review-layout">
        <Scene room={room} layout={pairData.agreed.layout} caption="Exact collective arrangement" />
        <ExampleRating score={sampleEndorsements[actor]} />
      </section> : <p className="note">The pair recorded no agreement. There is no final arrangement to endorse.</p>)}
      {stage === 'Wave 3' && <ExampleCards key={key} room={room}
        cards={pairData.evaluation.order[actor].map((alias, index) => {
          const candidate = pairData.evaluation.anonymous.find(item => item.alias === alias)!
          return { ...candidate, label: `Proposal ${alias}`, score: index === 0 ? sampleEndorsements[actor] : 5 }
        })} />}
    </main>
    <footer className="site-footer"><span>Example answers are isolated from saved survey responses.</span><span className="release-mark">Release {releaseId}</span><a href="demo-notice.html">Demonstration notice</a></footer>
  </>
}

function PracticeLayout({ room, layout }: { room: ReturnType<typeof roomById>; layout: Layout }) {
  const [draft, setDraft] = useState(layout)
  return <LayoutEditor room={room} layout={draft} onPlace={(objectId, destinationId) => setDraft({ ...draft, [objectId]: destinationId })}
    onRemove={objectId => setDraft(Object.fromEntries(Object.entries(draft).filter(([id]) => id !== objectId)))} />
}

function ExampleRating({ score }: { score: Score }) {
  return <>
    <RatingScale value={score} onRate={() => {}} disabled label="Example acceptance rating" />
    <p className="preview-answer">Example answer · {score} of 5 · {scale[score]}</p>
  </>
}

function ExampleCards({ room, cards, startAt = 0 }: {
  room: ReturnType<typeof roomById>; cards: readonly (Candidate & { label: string; score?: Score })[]; startAt?: number
}) {
  const [index, setIndex] = useState(startAt)
  const card = cards[index]
  return <section className="review-layout">
    <div className="panel-top"><h2>{card.label}</h2><p>{index + 1} of {cards.length} shown</p></div>
    <Scene room={room} layout={card.layout} />
    {card.score !== undefined && <ExampleRating score={card.score} />}
    {cards.length > 1 && <div className="candidate-tabs" role="group" aria-label="Example arrangements">
      {cards.map((item, i) => <button className="button secondary" type="button" key={item.id}
        aria-pressed={i === index} onClick={() => setIndex(i)}>{item.label}</button>)}
    </div>}
  </section>
}

function JointExample({ room, agreed }: { room: ReturnType<typeof roomById>; agreed?: Candidate }) {
  const [editing, setEditing] = useState(false)
  return <section className="review-layout">
    <h2>Example collective decision</h2>
    <p className="preview-answer">{agreed ? 'The pair chose Candidate C and gave “A workable compromise” as their reason.'
      : 'The pair could not agree and recorded no agreement.'}</p>
    {agreed && <Scene room={room} layout={agreed.layout} caption="Exact collective arrangement" />}
    <button className="button secondary" onClick={() => setEditing(!editing)}>{editing ? 'Close layout editor' : 'Try constructing a new layout'}</button>
    {editing && <PracticeLayout room={room} layout={agreed?.layout ?? {}} />}
  </section>
}

import { StrictMode, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Check, CircleAlert, House, LockKeyhole, ShieldCheck } from 'lucide-react'
import { counterpart } from './domain/cohorts'
import { coverage } from './domain/exports'
import { roomById } from './domain/rooms'
import { assessmentDone, partnerActor, pairOptions, pairTaskDone, soloDone, transition } from './domain/session'
import type { Command, Session } from './domain/session'
import { readSession, writeSession } from './storage'
import { FacilitatorTransport } from './pairTransport'
import { Confirm, StepHeading } from './components/common'
import { FullExport, Research } from './components/Research'
import { Assignment, Welcome } from './components/Welcome'
import { releaseId } from './buildInfo'
import { SupervisorPreview } from './components/SupervisorPreview'
import { SoloFlow } from './components/Solo'
import { Evaluation, Handoff, PairFlow } from './components/Paired'
import './styles.css'

function App() {
  const [screen, setScreen] = useState<'welcome' | 'assignment' | 'resume'>('welcome')
  const [guided, setGuided] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'failed'>('saved')
  const [message, setMessage] = useState('')
  const current = useRef<Session | null>(null)
  const pending = useRef(Promise.resolve())
  const failed = useRef(false)
  const [transport] = useState(() => new FacilitatorTransport())
  const actor = useSyncExternalStore(listener => transport.subscribe(listener), () => transport.viewer)

  useEffect(() => {
    let mounted = true
    readSession().then(saved => {
      if (!mounted) return
      current.current = saved
      setSession(saved)
      if (saved) setScreen('resume')
    }).catch(error => {
      if (!mounted) return
      failed.current = true
      setSaveStatus('failed')
      setMessage(error instanceof Error ? error.message : 'Could not open the local session.')
    }).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  function save(next: Session | null) {
    const expected = current.current
    current.current = next
    setSession(next)
    setSaveStatus('saving')
    pending.current = pending.current.then(async () => {
      if (failed.current && next) return
      try {
        await writeSession(next, expected)
        if (current.current === next) setSaveStatus('saved')
      } catch (error) {
        failed.current = true
        setSaveStatus('failed')
        setMessage(error instanceof Error ? error.message : 'The browser could not save the session.')
      }
    })
  }

  function send(...commands: Command[]) {
    const previous = current.current
    if (!previous || failed.current) return false
    try {
      const at = [new Date().toISOString(), previous.events.at(-1)!.at].sort().at(-1)!
      save(commands.reduce((value, command) => transition(value, command, at), previous))
      if (commands.some(command => command.type === 'pair_start')) transport.switchTo(null)
      setMessage('')
      return true
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The answer could not be saved.')
      return false
    }
  }

  function reset() {
    failed.current = false
    transport.switchTo(null)
    setMessage('')
    save(null)
    setScreen('welcome')
  }

  const pair = session?.activePair
  const task = session?.paired.find(entry => !pairTaskDone(entry))
  const review = session?.assessment.find(entry => !assessmentDone(entry))
  const solo = session?.solo.at(-1)
  const support = session?.partnerSupport[0]
  const supportActive = support && !support.q3LockedAt
  const wave = !pair ? 1 : task || !session?.assessment.length ? 2 : 3
  const section = session?.completedAt ? 'complete' : !pair
    ? supportActive ? `support-${actor}-${support.q2LockedAt ? 'q3' : support.q1LockedAt ? 'q2' : 'q1'}`
      : solo && !soloDone(session!) ? `solo-${solo.context}-${solo.q2LockedAt ? 'q3' : solo.q1LockedAt ? 'q2' : 'q1'}` : 'solo-summary'
    : task ? `${task.task.id}-${actor}-${task.joint?.origin ?? (task.private.A.choice && task.private.B.choice ? 'joint' : actor && task.private[actor].choice ? 'waiting' : 'private')}`
      : review ? `${review.task.id}-${actor}` : 'finish'

  useEffect(() => { document.querySelector<HTMLElement>('[data-screen-heading]')?.focus() }, [loading, screen, section])

  function survey() {
    if (!session) return null
    const room = roomById(session.participant.room)
    if (session.completedAt) return <>
      <StepHeading label="Walkthrough complete" title="Your demonstration is complete">
        <p>Download the verified local record or its response tables. The record is labeled {session.data_kind}.</p>
      </StepHeading>
      <div className="panel completion"><Check size={26} /><div><h2>{room.name} · {session.activePair?.id}</h2>
        <p>{session.paired.length} shared tasks · {session.assessment.length} blinded assessment tasks</p></div></div>
      <FullExport session={session} />
      <div className="footer-actions"><Confirm label="Start a new demonstration" title="Clear this local record?"
        description="Export any files you need first. Starting over clears the current browser record." onConfirm={reset} danger /></div>
    </>
    if (!pair) {
      if (solo && !soloDone(session)) return <SoloFlow key={section} room={room} session={session} solo={solo} send={send} busy={failed.current} />
      if (supportActive) {
        const partner = partnerActor(session)
        if (actor !== partner) return <>
          <StepHeading label="Facilitator handoff" title="Open the second private activity screen">
            <p>Hand the screen to Person {partner} for their own activity in Situation A.</p>
          </StepHeading>
          <button className="button primary" onClick={() => transport.switchTo(partner)}>Act as Person {partner}</button>
        </>
        const partnerSession = { ...session, participant: counterpart(session.assignedPair, partner), solo: [support] }
        return <SoloFlow key={section} room={room} session={partnerSession} solo={support} busy={failed.current}
          send={(...commands) => send(...commands.map(command => 'context' in command ? { ...command, actor: partner } : command))} />
      }
      const counts = coverage(session)
      const needsPartner = session.participant.cohort === 'test-b' && !support

      return <>
        <StepHeading label="Wave 1 · Session summary" title={session.contextOrder.length ? 'Individual tasks complete' : 'Known participant assignment'}>
          <p>{session.contextOrder.length
            ? `${counts.q1} preferred arrangements, ${counts.q2Rated} single-move ratings, and ${counts.q3Rated} whole-layout ratings are locked.`
            : 'This assignment begins with the two-person activities.'}</p>
        </StepHeading>
        <section className="panel"><h2>Continue to paired tasks</h2>
          {support?.q3LockedAt && <p>Both people have completed their individual activities.</p>}
          <p>Use one browser and switch privately between the two assigned people. Independent cross-device participation requires an approved backend.</p>
          <div className="export-buttons">{needsPartner ? <button className="button primary"
            onClick={() => send({ type: 'support_open' })}>Hand off for the second support set <ArrowRight size={17} /></button>
            : pairOptions(session).map(option => <button className="button primary" key={option.id}
            onClick={() => send({ type: 'pair_start', pairId: option.id })}>
            {option.id === session.assignedPair.id ? 'Continue with the assigned pair' : 'Continue with a new partner'} <ArrowRight size={17} />
          </button>)}</div>
          {pairOptions(session).length > 1 && <p className="note">The facilitator can choose a new partner for the illustrative blinded review.</p>}
        </section>
      </>
    }
    if (!task && !review) return <>
      <StepHeading label={session.assessment.length ? 'Wave 3 · Summary' : 'Wave 2 · Summary'} title="All assigned tasks are complete">
        <p>{session.assessment.length ? 'Both independent assessments are locked. Close the demo to export the sealed responses.'
          : 'The two paired decisions are recorded. You have reached the end of this assignment.'}</p>
      </StepHeading>
      <Confirm label="Close demonstration" title="Close this demonstration?" description="Closed answers can be exported from this browser."
        onConfirm={() => send({ type: 'complete' })} disabled={failed.current} />
    </>
    const handoff = <Handoff pair={pair} actor={actor} switchTo={person => transport.switchTo(person)} />
    if (!actor) return <>{handoff}<StepHeading label={`Wave ${wave} · Facilitator`} title="Choose whose screen to open">
      <p>Select an assigned person to open their private view.</p>
    </StepHeading></>
    return <>{handoff}
      {task ? <PairFlow key={section} room={room} pair={pair} actor={actor} position={session.paired.indexOf(task) + 1}
        send={send} busy={failed.current} entry={task} />
        : review && <Evaluation key={section} room={room} pair={pair} actor={actor} position={session.assessment.indexOf(review) + 1}
          send={send} busy={failed.current} entry={review} />}
    </>
  }

  return <>
    <a className="skip" href="#main">Skip to survey</a>
    <div className="demo-band"><ShieldCheck size={15} /> Research demonstration / Not live study</div>
    <header className="site-header"><div className="header-inner">
      <div className="brand"><span className="brand-mark"><House size={23} /></span><span><strong>Shared Spaces</strong><small>Phase 3 survey</small></span></div>
      {session && <span className="save-state" role="status">{saveStatus === 'saving' ? 'Saving…'
        : saveStatus === 'failed' ? 'Save interrupted' : <><Check size={15} /> Saved locally</>}</span>}
      <Research session={session} reset={reset} practice={() => { setGuided(true); setScreen('assignment') }} />
    </div></header>
    <main id="main" className={`content ${!session && screen === 'welcome' ? 'landing' : ''}`}>
      {message && <div className="error" role="alert"><CircleAlert size={19} /> {message}
        {failed.current && <><button className="button secondary" onClick={() => location.reload()}>Reload saved session</button>
          {!session && <Confirm label="Reset browser record" title="Delete the unreadable record?" description="The saved local record will be cleared." onConfirm={reset} danger />}</>}
      </div>}
      {loading ? <p role="status">Checking for a saved demonstration…</p>
        : session && screen === 'resume' ? <>
          <StepHeading label="Local session" title="Resume your demonstration">
            <p>{roomById(session.participant.room).name} · {session.participant.id} · {session.completedAt ? 'Completed' : `Wave ${wave}`}</p>
          </StepHeading>
          <div className="actions"><button className="button primary" onClick={() => setScreen('welcome')}>Open saved session <ArrowRight size={17} /></button>
          <a className="button secondary" href="?preview=1">Supervisor Preview</a></div>
        </> : session ? <>
          <ol className="progress" aria-label="Survey stages">{['Individual tasks', 'Paired decisions', 'Blinded review'].map((label, index) =>
            <li key={label} data-state={session.completedAt || index + 1 < wave ? 'done' : index + 1 === wave ? 'current' : 'pending'}
              aria-current={!session.completedAt && index + 1 === wave ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
          {session.data_kind === 'demo_fixture' && <p className="fixture-tag">Guided fixture session</p>}
          {survey()}
        </> : screen === 'assignment' ? <Assignment guided={guided} onBack={() => setScreen('welcome')}
          onStart={next => { if (!failed.current) { save(next); setScreen('welcome') } }} />
          : <Welcome onAssign={useFixture => { setGuided(useFixture); setScreen('assignment') }} />}
    </main>
    <footer className="site-footer"><span>Phase 3 · <span className="release-mark">Release {releaseId}</span></span><a href="demo-notice.html"><LockKeyhole size={14} /> Demonstration and privacy notice</a></footer>
  </>
}

const preview = new URLSearchParams(location.search).get('preview') === '1'
createRoot(document.getElementById('root')!).render(<StrictMode>{preview ? <SupervisorPreview /> : <App />}</StrictMode>)

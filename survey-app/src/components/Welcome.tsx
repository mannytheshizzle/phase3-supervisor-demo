import { ArrowRight, BookOpen, Coffee, House, Layers3, LayoutGrid, LockKeyhole, Sofa, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Cohort, cohortManifest, cohortNames, counterpart } from '../domain/cohorts'
import { Person, RoomId, feasible, roomById, rooms } from '../domain/rooms'
import { startSession } from '../domain/session'
import type { Session } from '../domain/session'
import { FixtureMode } from '../domain/tasks'
import { Scene } from './Scene'
import { StepHeading } from './common'

const roomIcons = { study: BookOpen, kitchen: Coffee, living: Sofa }

export function Welcome({ onAssign }: { onAssign: (guided: boolean) => void }) {
  const study = roomById('study')
  const featured = { headphones: 'open-shelf', notebook: 'desk', cable: 'drawer', controller: 'side-table', 'glasses-case': 'cabinet' }
  return <>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow"><House size={16} /> Household rearrangement study</p>
        <h1 tabIndex={-1} data-screen-heading>How should a<br className="desktop-break" /> shared room work?</h1>
        <p>Arrange everyday objects around an activity, compare alternative layouts, and see how two people decide what works for them.</p>
        <div className="hero-actions">
          <button className="button primary" onClick={() => onAssign(false)}>Begin demonstration <ArrowRight size={19} /></button>
          <button className="button secondary" onClick={() => onAssign(true)}>Guided supervisor walkthrough</button>
        </div>
        <p className="local-note"><LockKeyhole size={16} /> Saved in this browser. Use demonstration answers only.</p>
      </div>
      <div className="hero-scene">
        {feasible(study, featured) && <Scene room={study} layout={featured} />}
      </div>
    </section>
    <div className="wave-overview" aria-label="What you will do">
      {[
        [LayoutGrid, 'Individual tasks', 'Arrange one room across three activities and rate changes.'],
        [UsersRound, 'Paired decisions', 'Take two private perspectives, then discuss a shared arrangement.'],
        [Layers3, 'Blinded review', 'For held-out pairs, rate illustrative proposals independently.'],
      ].map(([Icon, label, text]) => {
        const WaveIcon = Icon as typeof LayoutGrid
        return <section className="overview-card" key={String(label)}><WaveIcon size={22} /><div><h2>{String(label)}</h2><p>{String(text)}</p></div></section>
      })}
    </div>
  </>
}

export function Assignment({ guided, onBack, onStart }: {
  guided: boolean; onBack: () => void; onStart: (session: Session) => void
}) {
  const [roomId, setRoom] = useState<RoomId>('study')
  const [cohort, setCohort] = useState<Cohort>('development')
  const [seedText, setSeed] = useState('31415')
  const [code, setCode] = useState('')
  const [person, setPerson] = useState<Person>('A')
  const [holdout, setHoldout] = useState(true)
  const [mode, setMode] = useState<FixtureMode>('duplicate')
  const seed = Number(seedText)
  const valid = seedText.trim() !== '' && Number.isSafeInteger(seed)
  const possible = useMemo(() => cohortManifest(valid ? seed : 31415).filter(pair => pair.cohort === cohort && pair.room === roomId),
    [valid, seed, cohort, roomId])
  const pair = possible.find(item => item.id === code) ?? possible[0]
  const assigned = counterpart(pair, person)
  const room = roomById(roomId)
  return <>
    <StepHeading label={guided ? 'Guided supervisor walkthrough' : 'Demo setup'} title="Choose an assignment">
      <p>Each person receives one room. The shared activity assigns two different roles in the same room.</p>
      {guided && <p className="note">The guided path enables optional fixture answers for the solo questions. Enter both facilitated perspectives yourself. Exports are labeled demo_fixture.</p>}
    </StepHeading>
    <form onSubmit={event => {
      event.preventDefault()
      if (!valid) return
      onStart(startSession({
        id: `demo-${crypto.randomUUID()}`, seed, pair, person, holdout, fixtureMode: mode, guided, at: new Date().toISOString(),
      }))
    }}>
      <fieldset className="room-choices"><legend>Room</legend>
        {rooms.map(item => {
          const Icon = roomIcons[item.id]
          return <label className="room-choice" key={item.id} data-chosen={roomId === item.id}>
            <input type="radio" name="room" checked={roomId === item.id} onChange={() => { setRoom(item.id); setCode('') }} />
            <Icon size={24} /><span><strong>{item.name}</strong><small>{item.activities.join(' · ')}</small></span>
          </label>
        })}
      </fieldset>
      <div className="assignment-grid panel">
        <label>Cohort
          <select value={cohort} onChange={event => { setCohort(Cohort.parse(event.target.value)); setCode('') }}>
            {Cohort.options.map(option => <option key={option} value={option}>{cohortNames[option]}</option>)}
          </select>
        </label>
        <label>Demo pair code
          <select value={pair.id} onChange={event => setCode(event.target.value)}>
            {possible.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
          </select>
        </label>
        <label>Your character and role in C
          <select value={person} onChange={event => setPerson(Person.parse(event.target.value))}>
            {Person.options.map(actor => <option key={actor} value={actor}>Person {actor} · {room.activities[counterpart(pair, actor).role]}</option>)}
          </select>
        </label>
        <label>Randomisation seed
          <input type="number" value={seedText} step={1} required onChange={event => setSeed(event.target.value)} />
        </label>
        <label>Second Wave 3 fixture
          <select value={mode} onChange={event => setMode(FixtureMode.parse(event.target.value))}>
            <option value="duplicate">Identical outputs (deduplicated)</option>
            <option value="abstention">One method abstains</option>
          </select>
        </label>
        <label className="checkbox"><input type="checkbox" checked={holdout} onChange={event => setHoldout(event.target.checked)} />
          Reserve eligible single-move ratings from fitting
        </label>
      </div>
      <p className="note">Demo participant {assigned.id}. {cohort === 'test-a'
        ? 'Test A reuses a known participant’s existing solo data and starts with the pair.'
        : cohort === 'test-b' ? 'Test B collects only the limited support items in context A before the pair.'
          : 'Complete all three solo contexts for this room.'}</p>
      <div className="review-nav">
        <button type="button" className="button secondary" onClick={onBack}>Back</button>
        <button type="submit" className="button primary" disabled={!valid}>Start assigned session <ArrowRight size={17} /></button>
      </div>
    </form>
  </>
}

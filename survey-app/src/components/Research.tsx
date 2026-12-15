import * as Dialog from '@radix-ui/react-dialog'
import { Download, FlaskConical } from 'lucide-react'
import { assessmentExport, coverage, fitExport, toCsv, verifySession } from '../domain/exports'
import { cohortManifest, cohortNames } from '../domain/cohorts'
import { people, roomById } from '../domain/rooms'
import type { Session } from '../domain/session'
import { Confirm, Modal } from './common'

function download(name: string, value: string, contentType: string) {
  const url = URL.createObjectURL(new Blob([value], { type: contentType }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const json = (name: string, value: unknown) => download(`${name}.json`, JSON.stringify(value, null, 2) + '\n', 'application/json')

export function FullExport({ session }: { session: Session }) {
  const [complete, name] = [session.completedAt, session.id]
  if (!complete) return <p className="note">Sealed assessment labels and private answers are available in the full export once the demonstration is closed.</p>
  return <div className="export-buttons">
    <button className="button primary" onClick={() => json(`${name}-session`, verifySession(session))}><Download size={17} /> Session JSON</button>
    {(['q1', 'q2', 'q3', 'q4', 'wave3'] as const).map(key => <button key={key} className="button secondary"
      onClick={() => download(`${name}-${key}.csv`, toCsv(assessmentExport(session).tables[key], ['data_kind', 'session_id']), 'text/csv;charset=utf-8')}>
      {key === 'wave3' ? 'Wave 3' : key.toUpperCase()} CSV</button>)}
    <button className="button secondary" onClick={() => json(`${name}-evaluation-metrics`, assessmentExport(session).metrics.map(metric => ({
      data_kind: session.data_kind, session_id: session.id, ...metric,
    })))}>Evaluation metrics</button>
  </div>
}

export function Research({ session, reset, practice }: { session: Session | null; reset: () => void; practice: () => void }) {
  const counts = session && coverage(session, true)
  const pairCompleted = session?.paired.filter(item => item.joint?.origin === 'no_agreement' || (
    item.endorsements.A && item.endorsements.B)).length ?? 0
  const privateLocked = session?.paired.flatMap(item => people.map(actor => item.private[actor].choice)).filter(Boolean).length ?? 0
  const reviewsLocked = session?.assessment.flatMap(item => people.map(actor => item.locked[actor])).filter(Boolean).length ?? 0
  const bank = session?.bank
  const warnings = session?.solo.flatMap(solo => solo.q3?.warnings.map(warning => `Context ${solo.context}. ${warning}`) ?? []) ?? []
  return <Modal trigger={<button className="button top-button"><FlaskConical size={17} /> Research view</button>}
    title="Research view" description="Facilitator controls for this demonstration. This browser view has no production authentication.">
    {!session || !counts || !bank ? <div>
      <p>Start an assignment to inspect its candidate manifest and coverage.</p>
      <Dialog.Close className="button secondary" onClick={practice}>Practice with sample answers</Dialog.Close>
    </div> : <>
      <dl className="details">
        <div><dt>Session</dt><dd>{session.id}</dd></div>
        <div><dt>Participant</dt><dd>{session.participant.id} · {cohortNames[session.participant.cohort]}</dd></div>
        <div><dt>Role</dt><dd>{roomById(session.participant.room).activities[session.participant.role]}</dd></div>
        <div><dt>Pair</dt><dd>{(session.activePair ?? session.assignedPair).id} · {(session.activePair ?? session.assignedPair).edge}</dd></div>
        <div><dt>Seed</dt><dd>{session.seed}</dd></div>
        <div><dt>Context order</dt><dd>{session.contextOrder.join(' → ') || 'Existing Wave 1 data assumed'}</dd></div>
        <div><dt>Layout universe</dt><dd>{bank.rawCount.toLocaleString()} raw · {(bank.development.length + bank.reserved.length).toLocaleString()} feasible</dd></div>
        <div><dt>Layout banks</dt><dd>{bank.development.length} development · {bank.reserved.length} reserved</dd></div>
        <div><dt>Q1 coverage</dt><dd>{counts.q1} of {counts.contexts} locked</dd></div>
        <div><dt>Q2 coverage</dt><dd>{counts.q2Rated} of {counts.q2Required} rated · {counts.q2Required - counts.q2Rated - counts.q2Skipped} absent · {counts.q2Skipped} deferred · {counts.impossible} N/A</dd></div>
        <div><dt>Q3 coverage</dt><dd>{counts.q3Rated} of {counts.q3Required} rated</dd></div>
        <div><dt>Q4 coverage</dt><dd>{privateLocked} of {session.paired.length * 2} private submissions locked · {pairCompleted} of {session.paired.length} tasks closed</dd></div>
        <div><dt>Wave 3 coverage</dt><dd>{reviewsLocked} of {session.assessment.length * 2} independent reviews locked</dd></div>
        <div><dt>Holdout cells and layouts</dt><dd>{counts.sealed} excluded from fitting</dd></div>
      </dl>
      <p className="note">Configured dimensions are demonstration assumptions. Validate physical placements and approve the split manifest before research use.</p>
      {warnings.length > 0 && <ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      <div className="export-buttons">
        <button className="button secondary" onClick={() => json(`${session.id}-assignments`, {
          data_kind: session.data_kind, seed: session.seed, pairs: cohortManifest(session.seed),
        })}>Assignment manifest</button>
        <button className="button secondary" onClick={() => json(`${session.id}-candidate-bank`, {
          data_kind: session.data_kind, bank, q3: session.solo.map(solo => ({ context: solo.context, plan: solo.q3 })),
        })}>Candidate manifest</button>
        <button className="button secondary" onClick={() => json(`${session.id}-fit-only`, fitExport(session))}>Solo fit-only JSON</button>
      </div>
      <FullExport session={session} />
      <Confirm label="Reset this browser" title="Delete the saved demo?" description="This deletes the local session and its answers. Downloaded files stay on your device."
        onConfirm={reset} danger />
    </>}
  </Modal>
}

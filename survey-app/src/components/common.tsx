import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, Check, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Score } from '../domain/session'

export const scale: Record<Score, string> = {
  1: 'Completely unacceptable', 2: 'Unacceptable', 3: 'Unsure / neutral', 4: 'Acceptable', 5: 'Completely acceptable',
}

export function RatingScale({ value, onRate, disabled, label = 'Acceptance rating' }: {
  value?: Score; onRate: (score: Score) => void; disabled?: boolean; label?: string
}) {
  const scores: Score[] = [1, 2, 3, 4, 5]
  return <fieldset className="rating-scale" disabled={disabled}>
    <legend>{label}</legend>
    <div className="rating-options">{scores.map(score =>
      <button key={score} type="button" className="rating" aria-label={`${score} ${scale[score]}`}
        aria-pressed={value === score} onClick={() => onRate(score)}>
        <strong>{score}</strong><span>{scale[score]}</span>
      </button>)}</div>
  </fieldset>
}

export function Modal({ trigger, title, children, description }: {
  trigger: ReactNode; title: string; description: string; children: ReactNode
}) {
  return <Dialog.Root>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="modal-overlay" />
      <Dialog.Content className="modal">
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Description>{description}</Dialog.Description>
        <div className="modal-body">{children}</div>
        <Dialog.Close className="icon-button modal-close" aria-label="Close dialog"><X size={19} /></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function Confirm({ label, title, description, onConfirm, disabled = false, danger = false }: {
  label: string; title: string; description: string; onConfirm: () => void; disabled?: boolean; danger?: boolean
}) {
  return <Modal trigger={<button className={danger ? 'button secondary' : 'button primary'} disabled={disabled}>
    {label}{!danger && <ArrowRight size={17} />}
  </button>} title={title} description={description}>
    <div className="actions">
      <Dialog.Close className="button secondary">Cancel</Dialog.Close>
      <Dialog.Close className="button primary" onClick={onConfirm}>Confirm <Check size={17} /></Dialog.Close>
    </div>
  </Modal>
}

export function StepHeading({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return <div className="step-heading">
    <p className="eyebrow">{label}</p>
    <h1 tabIndex={-1} data-screen-heading>{title}</h1>
    {children && <div className="prompt">{children}</div>}
  </div>
}

import type { Person } from './domain/rooms'

// A future transport must fetch a server-projected view for the authenticated participant.
export interface PairTransport {
  readonly mode: 'facilitator' | 'approved-remote'
  readonly viewer: Person | null
  switchTo(person: Person | null): void
  subscribe(listener: () => void): () => void
}

export class FacilitatorTransport implements PairTransport {
  readonly mode = 'facilitator'
  private person: Person | null = null
  private readonly listeners = new Set<() => void>()

  get viewer() { return this.person }

  switchTo(person: Person | null) {
    this.person = person
    this.listeners.forEach(listener => listener())
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
}

import { verifySession } from './domain/exports'
import type { Session } from './domain/session'

export class StaleSession extends Error {}

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('phase3-supervisor-survey', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('sessions')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readSession() {
  const db = await database()
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction('sessions').objectStore('sessions').get('current')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return value === undefined ? null : verifySession(value)
  } finally {
    db.close()
  }
}

export async function writeSession(next: Session | null, expected: Session | null) {
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('sessions', 'readwrite')
      const store = transaction.objectStore('sessions')
      const request = store.get('current')
      let stale = false
      request.onsuccess = () => {
        const current = request.result as Session | undefined
        if (next && (current?.id !== expected?.id || current?.events.length !== expected?.events.length)) {
          stale = true
          transaction.abort()
        } else if (next) {
          store.put(next, 'current')
        } else {
          store.delete('current')
        }
      }
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(stale ? new StaleSession('Another tab changed this demonstration. Reload to resume its saved state.') : transaction.error)
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

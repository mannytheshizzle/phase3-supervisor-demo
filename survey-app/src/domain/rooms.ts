import { z } from 'zod'
import definitions from './rooms.json' with { type: 'json' }

export const RoomId = z.enum(['study', 'kitchen', 'living'])
export const Context = z.enum(['A', 'B', 'C'])
export const Person = z.enum(['A', 'B'])
export const people = Person.options
export const Role = z.union([z.literal(0), z.literal(1)])
const size = { width: z.number().positive(), depth: z.number().positive(), height: z.number().positive() }
export const ObjectSpec = z.object({ id: z.string(), name: z.string(), ...size }).readonly()
export const Destination = ObjectSpec
export const Room = z.object({
  id: RoomId, name: z.string(), sharedSurface: z.string(),
  objects: z.array(ObjectSpec).length(5).readonly(),
  destinations: z.array(Destination).length(5).readonly(),
  activities: z.tuple([z.string(), z.string()]).readonly(),
  shared: z.tuple([z.string(), z.string()]).readonly(),
  evaluation: z.tuple([z.string(), z.string()]).readonly(),
}).readonly()
export type Room = z.infer<typeof Room>
export type RoomId = z.infer<typeof RoomId>
export type Context = z.infer<typeof Context>
export type Person = z.infer<typeof Person>
export type Role = z.infer<typeof Role>

export const rooms = z.array(Room).parse(definitions)
export function roomById(id: RoomId) {
  return rooms.find(room => room.id === id)!
}

export const rule = 'demo-single-row-centimetres-v1'
export const FeasibilityConstraint = z.literal(rule)
export const Layout = z.record(z.string(), z.string()).readonly()
export type Layout = z.infer<typeof Layout>
export const CandidateShape = z.object({ id: z.string(), layout: Layout })
export const Candidate = CandidateShape.readonly()
export type Candidate = z.infer<typeof Candidate>

export function layoutId(room: Room, layout: Layout) {
  return [room.id, ...room.objects.map(object => layout[object.id])].join('/')
}

export function feasible(room: Room, layout: Layout, complete = true) {
  const entries = Object.entries(layout)
  if (complete && entries.length !== room.objects.length) return false
  const usedWidth = new Map<string, number>()
  for (const [objectId, destinationId] of entries) {
    const object = room.objects.find(item => item.id === objectId)
    const destination = room.destinations.find(item => item.id === destinationId)
    if (!object || !destination) return false
    const width = (usedWidth.get(destinationId) ?? 0) + object.width
    if (width > destination.width || object.depth > destination.depth || object.height > destination.height) return false
    usedWidth.set(destinationId, width)
  }
  return true
}

export function contextText(room: Room, context: Context, role: Role) {
  return context === 'C'
    ? `${room.shared[0]} Your role is ${room.activities[role]}.`
    : `Imagine you are ${room.activities[context === 'A' ? 0 : 1]} alone in this room.`
}

export function activity(room: Room, context: Context, role: Role) {
  return context === 'C'
    ? `${room.activities[role]} while sharing the ${room.sharedSurface}`
    : `${room.activities[context === 'A' ? 0 : 1]} alone`
}

import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  Book, BookOpen, Cable, Coffee, Gamepad2, Glasses, Headphones, Milk, Package, LayoutGrid, Notebook,
  PanelsTopLeft, Puzzle, RectangleHorizontal, Smartphone, Utensils,
} from 'lucide-react'
import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Layout, Room } from '../domain/rooms'
import { feasible } from '../domain/rooms'
import { FurnitureArt, RoomBackdrop } from './FurnitureArt'

const objectIcons = {
  headphones: Headphones, notebook: Notebook, cable: Cable, controller: Gamepad2, 'glasses-case': Glasses,
  mug: Coffee, 'tea-tin': Package, 'cutting-board': RectangleHorizontal, 'utensil-jar': Utensils, 'spice-jar': Milk,
  book: BookOpen, remote: Smartphone, blanket: PanelsTopLeft, 'puzzle-box': Puzzle,
}
const enclosed = new Set(['drawer', 'cabinet', 'cupboard', 'side-cabinet'])

function ItemIcon({ id, size = 18 }: { id: string; size?: number }) {
  const Icon = objectIcons[id as keyof typeof objectIcons] ?? Book
  return <Icon size={size} aria-hidden="true" />
}

type ObjectSpec = Room['objects'][number]
type Destination = Room['destinations'][number]

function ObjectToken({ object, highlighted }: { object: ObjectSpec; highlighted?: boolean }) {
  return <span data-object={object.id} className={`object-chip ${highlighted ? 'moved' : ''}`}><ItemIcon id={object.id} />{object.name}</span>
}

function activateWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, activate: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    activate()
  }
}

function Place({
  destination, room, layout, moved, marked, onPlace, allowed, blocked,
}: {
  destination: Destination; room: Room; layout: Layout; moved?: string; marked?: string
  onPlace?: () => void; allowed?: boolean; blocked?: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: destination.id, disabled: !onPlace })
  const explanation = useId()
  const occupants = room.objects.filter(object => layout[object.id] === destination.id)
  const isMarked = marked === destination.id
  return <div ref={setNodeRef} data-destination={destination.id}
    className={`place place-${room.destinations.indexOf(destination)} ${isOver && allowed ? 'over' : ''} ${allowed ? 'available' : ''}`}
    data-marked={isMarked} data-blocked={allowed === false}>
    <div className="place-heading">
      {onPlace
        ? <button className="place-button" type="button" aria-disabled={allowed === false || allowed === undefined} onClick={onPlace}
          onKeyDown={event => activateWithKeyboard(event, onPlace)} aria-label={`Place in ${destination.name}`}
          aria-describedby={blocked ? explanation : undefined}>{destination.name}</button>
        : <strong>{destination.name}</strong>}
    </div>
    <FurnitureArt destination={destination.id} />
    <div className="occupants">
      {occupants.length ? occupants.map(object => <ObjectToken key={object.id} object={object} highlighted={object.id === moved} />)
        : <span className="vacant">Empty</span>}
    </div>
    {blocked && <small className="fit-note" id={explanation}>{blocked}</small>}
    {enclosed.has(destination.id) && <details className="storage-inspection">
      <summary>Inspect contents</summary>
      <p>{occupants.length ? occupants.map(object => object.name).join(', ') : 'Nothing inside.'}</p>
    </details>}
  </div>
}

type FloorProps = {
  room: Room; layout: Layout; moved?: string; marked?: string
  place?: (destinationId: string) => void; blocked?: (destination: Destination) => string | undefined
  selecting?: boolean
}
function Floorplan({ room, layout, moved, marked, place, blocked, selecting }: FloorProps) {
  return <div className="floorplan" data-room={room.id}>
    <div className="floor-detail"><RoomBackdrop /></div>
    {room.destinations.map(destination => {
      const reason = blocked?.(destination)
      return <Place key={destination.id} room={room} destination={destination} layout={layout} moved={moved} marked={marked}
        allowed={selecting ? !reason : undefined} blocked={reason} onPlace={place ? () => place(destination.id) : undefined} />
    })}
  </div>
}

export function Scene({ room, layout, moved, marked, caption }: {
  room: Room; layout: Layout; moved?: string; marked?: string; caption?: string
}) {
  const label = useId()
  return <section className="scene" aria-labelledby={label}>
    <div className="scene-title"><span id={label}><LayoutGrid size={17} /> {caption ?? `${room.name} layout`}</span></div>
    <Floorplan room={room} layout={layout} moved={moved} marked={marked} />
  </section>
}

function TrayObject({ object, selected, assigned, onSelect }: { object: ObjectSpec; selected: boolean; assigned?: string; onSelect: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: object.id, attributes: { roleDescription: 'movable object' },
  })
  return <button type="button" ref={setNodeRef} className={`tray-object ${isDragging ? 'dragging' : ''}`}
    style={transform ? { transform: `translate3d(${transform.x}px,${transform.y}px,0)` } : undefined}
    {...attributes} {...listeners} aria-label={`Select ${object.name}`} aria-pressed={selected} onClick={onSelect}
    onKeyDown={event => activateWithKeyboard(event, onSelect)}>
    <ItemIcon id={object.id} size={20} /><span><strong>{object.name}</strong><small>{assigned ?? 'Unplaced'}</small></span>
  </button>
}

export function LayoutEditor({ room, layout, onPlace, onRemove }: {
  room: Room; layout: Layout; onPlace: (objectId: string, destinationId: string, input: 'click' | 'drag') => void
  onRemove: (objectId: string) => void
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  function reasonFor(objectId: string, destination: Destination) {
    if (feasible(room, { ...layout, [objectId]: destination.id }, false)) return
    const object = room.objects.find(item => item.id === objectId)!
    return feasible(room, { [objectId]: destination.id }, false)
      ? `Needs more room beside the objects already in ${destination.name.toLowerCase()}.`
      : `${object.name} does not fit in ${destination.name.toLowerCase()}.`
  }
  const placement = (objectId: string, destinationId: string, input: 'click' | 'drag') => {
    const destination = room.destinations.find(item => item.id === destinationId)!
    const reason = reasonFor(objectId, destination)
    if (reason) {
      setMessage(reason)
      return
    }
    onPlace(objectId, destinationId, input)
    setMessage(`${room.objects.find(object => object.id === objectId)?.name} placed in ${destination.name}.`)
    setSelected(null)
    if (input === 'click') {
      const remaining = room.objects.find(object => object.id !== objectId && !layout[object.id])
      const pick = remaining ?? room.objects.find(object => object.id === objectId)
      const controls = document.querySelectorAll<HTMLButtonElement>('.tray-object')
      const next = [...controls].find(control => control.getAttribute('aria-label') === `Select ${pick?.name}`)
      next?.focus({ preventScroll: true })
    }
  }
  function dragEnd({ active, over }: DragEndEvent) {
    if (over) placement(String(active.id), String(over.id), 'drag')
  }
  function returnToTray() {
    if (!selected) return
    const object = room.objects.find(object => object.id === selected)!
    onRemove(selected)
    setMessage(`${object.name} returned to the tray.`)
    setSelected(null)
    document.querySelector<HTMLButtonElement>(`.tray-object[aria-label="Select ${object.name}"]`)?.focus()
  }
  return <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={({ active }) => setSelected(String(active.id))} onDragEnd={dragEnd} onDragCancel={() => setSelected(null)}>
    <section className="scene" aria-label="Arrangement editor">
      <div className="scene-title"><span><LayoutGrid size={17} /> {room.name} layout</span><span>{Object.keys(layout).length} of 5 placed</span></div>
      <div className="editor-tools">
        <p>Drag an object to a piece of furniture, or select it and choose a destination. Outlined destinations can take the selected object.</p>
        <div className="tray" role="group" aria-label="Objects">{room.objects.map(object => <TrayObject key={object.id} object={object}
          selected={selected === object.id} assigned={room.destinations.find(destination => destination.id === layout[object.id])?.name}
          onSelect={() => { setSelected(object.id); setMessage(`Choose a destination for ${object.name}.`) }} />)}</div>
      </div>
      <Floorplan room={room} layout={layout} selecting={Boolean(selected)}
        blocked={destination => selected ? reasonFor(selected, destination) : undefined}
        place={destinationId => { if (selected) placement(selected, destinationId, 'click') }} />
      {selected && layout[selected] && <button className="button text-button"
        onClick={returnToTray} onKeyDown={event => activateWithKeyboard(event, returnToTray)}>Return selected object to tray</button>}
      <p className="scene-status" aria-live="polite">{message || 'Placement uses the configured demonstration dimensions.'}</p>
    </section>
  </DndContext>
}

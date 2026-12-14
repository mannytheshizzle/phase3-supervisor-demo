import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  Armchair, Book, BookOpen, Boxes, Cable, Coffee, CookingPot, Gamepad2, Glasses,
  Headphones, LayoutGrid, Notebook, PanelsTopLeft, Puzzle, RectangleHorizontal, Smartphone,
  Rows3, Table2, Utensils,
} from 'lucide-react'
import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Layout, Room } from '../domain/rooms'
import { feasible } from '../domain/rooms'

const objectIcons = {
  headphones: Headphones, notebook: Notebook, cable: Cable, controller: Gamepad2, 'glasses-case': Glasses,
  mug: Coffee, 'tea-tin': Boxes, 'cutting-board': RectangleHorizontal, 'utensil-jar': Utensils, 'spice-jar': CookingPot,
  book: BookOpen, remote: Smartphone, blanket: PanelsTopLeft, 'puzzle-box': Puzzle,
}
const screens = {
  desk: Table2, 'open-shelf': Rows3, drawer: PanelsTopLeft, 'side-table': Table2, cabinet: Boxes,
  counter: Table2, cupboard: Boxes, trolley: LayoutGrid, 'coffee-table': Table2, 'tv-stand': RectangleHorizontal,
  sofa: Armchair, 'side-cabinet': Boxes,
}

function ItemIcon({ id, size = 18 }: { id: string; size?: number }) {
  const Icon = objectIcons[id as keyof typeof objectIcons] ?? Book
  return <Icon size={size} aria-hidden="true" />
}

type ObjectSpec = Room['objects'][number]
type Destination = Room['destinations'][number]

function ObjectToken({ object, highlighted }: { object: ObjectSpec; highlighted?: boolean }) {
  return <span className={`object-chip ${highlighted ? 'moved' : ''}`}><ItemIcon id={object.id} />{object.name}</span>
}

function activateWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, activate: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    activate()
  }
}

function Place({
  destination, room, layout, moved, onPlace, allowed,
}: {
  destination: Destination; room: Room; layout: Layout; moved?: string; onPlace?: () => void; allowed?: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: destination.id, disabled: !onPlace || !allowed })
  const Icon = screens[destination.id as keyof typeof screens] ?? Table2
  const occupants = room.objects.filter(object => layout[object.id] === destination.id)
  return <div ref={setNodeRef} className={`place place-${room.destinations.indexOf(destination)} ${isOver ? 'over' : ''} ${allowed ? 'available' : ''}`}>
    <div className="place-heading">
      <Icon size={19} aria-hidden="true" />
      {onPlace && allowed !== undefined
        ? <button className="place-button" type="button" disabled={!allowed} onClick={onPlace} onKeyDown={event => activateWithKeyboard(event, onPlace)} aria-label={`Place in ${destination.name}`}>{destination.name}</button>
        : <strong>{destination.name}</strong>}
    </div>
    <div className="occupants">
      {occupants.length ? occupants.map(object => <ObjectToken key={object.id} object={object} highlighted={object.id === moved} />)
        : <span className="vacant">Empty</span>}
    </div>
  </div>
}

export function Scene({ room, layout, moved, original }: { room: Room; layout: Layout; moved?: string; original?: string }) {
  const label = useId()
  return <section className="scene" aria-labelledby={label}>
    <div className="scene-title"><span id={label}><LayoutGrid size={17} /> {room.name} layout</span><span>Five fixed destinations</span></div>
    {moved && <p className="move-key">Highlighted object moves from {original}.</p>}
    <div className="floorplan">
      {room.destinations.map(destination => <Place key={destination.id} room={room} destination={destination} layout={layout} moved={moved} />)}
    </div>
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
  const canPlace = (objectId: string, destinationId: string) => feasible(room, { ...layout, [objectId]: destinationId }, false)
  const placement = (objectId: string, destinationId: string, input: 'click' | 'drag') => {
    if (!canPlace(objectId, destinationId)) {
      setMessage('That object does not fit in the available space.')
      return
    }
    onPlace(objectId, destinationId, input)
    setMessage(`${room.objects.find(object => object.id === objectId)?.name} placed in ${room.destinations.find(destination => destination.id === destinationId)?.name}.`)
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
        <p>Drag an object, or select it and choose a destination.</p>
        <div className="tray" role="group" aria-label="Objects">{room.objects.map(object => <TrayObject key={object.id} object={object}
          selected={selected === object.id} assigned={room.destinations.find(destination => destination.id === layout[object.id])?.name}
          onSelect={() => { setSelected(object.id); setMessage(`Choose a destination for ${object.name}.`) }} />)}</div>
      </div>
      <div className="floorplan">
        {room.destinations.map(destination => <Place key={destination.id} room={room} destination={destination} layout={layout}
          allowed={selected ? canPlace(selected, destination.id) : undefined}
          onPlace={() => { if (selected) placement(selected, destination.id, 'click') }} />)}
      </div>
      {selected && layout[selected] && <button className="button text-button"
        onClick={returnToTray} onKeyDown={event => activateWithKeyboard(event, returnToTray)}>Return selected object to tray</button>}
      <p className="scene-status" aria-live="polite">{message || 'Placement uses the configured demonstration dimensions.'}</p>
    </section>
  </DndContext>
}

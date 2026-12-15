import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { bankFor, decodeCandidate } from '../src/domain/candidates'
import { roomById } from '../src/domain/rooms'
import { verifySession } from '../src/domain/exports'

async function confirm(page: Page, label: string) {
  await page.getByRole('button', { name: label, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
}

async function capture(page: Page, file: string) {
  if (!process.env.PHASE3_CAPTURE) return
  await mkdir('docs/screenshots', { recursive: true })
  await page.screenshot({ path: `docs/screenshots/${file}.png`, fullPage: true, animations: 'disabled' })
}

async function setup(page: Page, guided = false) {
  await page.goto('./')
  await expect(page.getByText('Research demonstration / Not live study')).toBeVisible()
  if (guided) {
    await page.getByRole('button', { name: 'Research view' }).click()
    await page.getByRole('button', { name: 'Practice with sample answers' }).click()
  } else {
    await page.getByRole('button', { name: 'Begin demonstration' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Choose an assignment' })).toBeVisible()
}

test('completes study-room Wave 1 by keyboard, resumes, then completes Q4 and blinded Wave 3', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const room = roomById('study')
  const baseline = decodeCandidate(room, bankFor(room, 31415).references[1]).layout
  await page.goto('./')
  await capture(page, '01-welcome')
  await setup(page)
  await page.getByRole('button', { name: 'Start assigned session' }).click()
  for (let index = 0; index < 3; index++) {
    await expect(page.getByRole('heading', { name: 'Arrange the room' })).toBeVisible()
    for (const object of room.objects) {
      const destination = room.destinations.find(item => item.id === baseline[object.id])!
      await page.getByRole('button', { name: `Select ${object.name}`, exact: true }).press('Enter')
      await page.getByRole('button', { name: `Place in ${destination.name}`, exact: true }).press('Enter')
    }
    await expect(page.getByText('5 of 5 placed')).toBeVisible()
    if (index === 0) {
      await capture(page, '02-preferred-arrangement')
      await expect(page.getByRole('status').filter({ hasText: 'Saved locally' })).toBeVisible()
      await page.reload()
      await page.getByRole('button', { name: 'Open saved session' }).click()
      await expect(page.getByText('5 of 5 placed')).toBeVisible()
    }
    await confirm(page, 'Lock preferred arrangement')
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByRole('table').getByText('Original', { exact: true })).toHaveCount(5)
    await expect(page.getByRole('table').getByText('N/A', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lock single-move ratings' })).toBeDisabled()
    const grid = page.locator('.grid-cell')
    const count = await grid.count()
    for (let i = 0; i < count; i++) {
      await grid.nth(i).press('Enter')
      await expect(page.locator('.object-chip.moved')).toHaveCount(2)
      if (i === 0) {
        const [original, proposal] = await page.locator('.scene-comparison .floorplan').evaluateAll(plans => plans.map(plan =>
          Object.fromEntries([...plan.querySelectorAll<HTMLElement>('[data-object]')].map(item =>
            [item.dataset.object, item.closest<HTMLElement>('[data-destination]')!.dataset.destination]))))
        expect(Object.keys(original)).toHaveLength(5)
        expect(Object.keys(original).filter(id => original[id] !== proposal[id])).toHaveLength(1)
      }
      if (index === 0 && i === 0) await capture(page, '03-single-move-preview')
      await page.getByRole('button', { name: '3 Unsure / neutral', exact: true }).press('Enter')
      await expect(page.getByRole('heading', { name: 'Your preferred arrangement' })).toBeVisible()
      await expect(grid.nth(i)).toBeFocused()
    }
    await confirm(page, 'Lock single-move ratings')
    for (let position = 0; position < 8; position++) {
      await expect(page.getByRole('heading', { name: `Arrangement ${position + 1} of 8`, exact: true })).toBeVisible()
      await page.getByRole('button', { name: '4 Acceptable', exact: true }).press('Enter')
      if (index === 0 && position === 0) await capture(page, '04-whole-layout-review')
      if (position < 7) await page.getByRole('button', { name: 'Next', exact: true }).click()
    }
    await confirm(page, 'Lock whole-layout ratings')
  }
  await expect(page.getByRole('heading', { name: 'Individual tasks complete' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue with a new partner' }).click()
  for (let index = 0; index < 2; index++) {
    for (const actor of ['A', 'B']) {
      await page.getByRole('button', { name: `Act as Person ${actor}`, exact: true }).click()
      if (index === 0 && actor === 'A') await capture(page, '05-private-pair-rating')
      for (const candidate of ['A', 'B', 'C', 'D']) {
        await page.getByRole('button', { name: `Preview candidate ${candidate}`, exact: true }).click()
        await expect(page.getByRole('button', { name: '4 Acceptable', exact: true })).toHaveAttribute('aria-pressed', 'false')
        await page.getByRole('button', { name: '4 Acceptable', exact: true }).click()
      }
      await page.getByRole('button', { name: 'Continue to private choice' }).click()
      await page.getByRole('radio', { name: actor === 'A' ? 'Candidate A' : 'None', exact: true }).check()
      await confirm(page, 'Lock private choice and ratings')
      if (actor === 'A') {
        await expect(page.getByRole('heading', { name: 'Your private choice is locked' })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Discuss and decide together' })).toHaveCount(0)
      }
    }
    await expect(page.getByRole('heading', { name: 'Discuss and decide together' })).toBeVisible()
    if (!index) {
      await page.getByRole('button', { name: 'Construct a new layout' }).click()
      const pair = await page.locator('.handoff strong').textContent()
      expect(pair).toContain('test-a')
      const displayed = []
      await page.getByRole('button', { name: 'Select a candidate' }).click()
      for (const candidate of ['A', 'B', 'C', 'D']) {
        await page.getByRole('button', { name: `Candidate ${candidate}`, exact: true }).click()
        displayed.push(await page.locator('.floorplan').innerText())
      }
      await page.getByRole('button', { name: 'Construct a new layout' }).click()
      for (const object of room.objects) {
        const destination = room.destinations.find(item => item.id === baseline[object.id])!
        await page.getByRole('button', { name: `Select ${object.name}`, exact: true }).press('Enter')
        await page.getByRole('button', { name: `Place in ${destination.name}`, exact: true }).press('Enter')
      }
      const arranged = await page.locator('.floorplan').innerText()
      expect(displayed).not.toContain(arranged)
      await page.getByLabel('Why did you choose this option?').selectOption('compromise')
      await page.getByRole('checkbox', { name: /Both people agreed/ }).check()
      await capture(page, '06-joint-construction')
      await confirm(page, 'Lock collective decision')
      await page.getByRole('button', { name: '2 Unacceptable', exact: true }).click()
      await confirm(page, 'Lock private endorsement')
      await page.getByRole('button', { name: 'Act as Person A', exact: true }).click()
      await page.getByRole('button', { name: '5 Completely acceptable', exact: true }).click()
      await confirm(page, 'Lock private endorsement')
    } else {
      await page.getByRole('button', { name: 'No agreement', exact: true }).click()
      await confirm(page, 'Record no agreement')
    }
  }
  for (let index = 0; index < 2; index++) {
    for (const actor of ['A', 'B']) {
      await page.getByRole('button', { name: `Act as Person ${actor}`, exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Review anonymous proposed layouts' })).toBeVisible()
      await expect(page.getByText(/method M[12]/i)).toHaveCount(0)
      const proposals = page.getByRole('button', { name: /^Show proposal/ })
      const count = await proposals.count()
      if (index === 0 && actor === 'A') await capture(page, '07-blinded-review')
      if (index === 0) expect(count).toBe(2)
      if (index === 1) expect(count).toBe(0)
      for (let position = 0; position < Math.max(count, 1); position++) {
        if (count) await proposals.nth(position).click()
        await expect(page.getByRole('button', { name: '4 Acceptable', exact: true })).toHaveAttribute('aria-pressed', 'false')
        await page.getByRole('button', { name: '4 Acceptable', exact: true }).click()
      }
      await confirm(page, 'Lock independent review')
    }
  }
  await confirm(page, 'Close demonstration')
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Session JSON', exact: true }).click()
  const file = await downloaded
  const session = verifySession(JSON.parse(await readFile((await file.path())!, 'utf8')))
  expect(session.solo.map(item => item.context).sort()).toEqual(['A', 'B', 'C'])
  expect(session.paired[0].endorsements.B?.value).toBe(2)
  expect(session.paired[1].joint?.origin).toBe('no_agreement')
  expect(session.assessment[1].task.anonymous).toHaveLength(1)
  expect(session.data_kind).toBe('demonstration')
  expect(errors).toEqual([])
})

test('keeps the arrangement and move grid inside a mobile viewport and supports pointer drag', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 })
  await setup(page, true)
  await page.getByRole('button', { name: 'Start assigned session' }).click()
  const source = page.getByRole('button', { name: 'Select Headphones', exact: true })
  const destination = page.locator('.place-1')
  await source.scrollIntoViewIfNeeded()
  await destination.scrollIntoViewIfNeeded()
  const from = (await source.boundingBox())!
  const to = (await destination.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 2 })
  const target = (await destination.boundingBox()) ?? to
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 })
  await expect(destination).toHaveClass(/over/)
  await page.mouse.up()
  await expect(page.getByText('1 of 5 placed')).toBeVisible()
  await expect(destination.getByText('Headphones')).toBeVisible()
  await source.press('Enter')
  await page.getByRole('button', { name: 'Return selected object to tray' }).press('Enter')
  await expect(page.getByText('0 of 5 placed')).toBeVisible()
  await source.press('Enter')
  await page.getByRole('button', { name: 'Place in Open shelf', exact: true }).press('Space')
  await expect(page.getByText('1 of 5 placed')).toBeVisible()
  for (const [object, place] of [['Notebook', 'Desk'], ['Cable', 'Drawer'], ['Controller', 'Side table'], ['Glasses case', 'Cabinet']]) {
    await page.getByRole('button', { name: `Select ${object}`, exact: true }).press('Enter')
    await page.getByRole('button', { name: `Place in ${place}`, exact: true }).press('Enter')
  }
  await confirm(page, 'Lock preferred arrangement')
  await expect(page.getByRole('table')).toBeVisible()
  await page.locator('.grid-cell').first().click()
  await expect(page.getByRole('button', { name: '5 Completely acceptable', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  for (const button of await page.getByRole('button').all()) {
    if (await button.isVisible()) expect((await button.innerText()).trim() || await button.getAttribute('aria-label')).toBeTruthy()
  }
  await capture(page, '08-mobile-preview')
})

test('requires both Test B support sets before opening the paired tasks', async ({ page }) => {
  await setup(page, true)
  await page.getByRole('radio', { name: /Kitchen/ }).check()
  await page.getByText('Researcher setup', { exact: true }).click()
  await page.getByLabel('Cohort').selectOption('test-b')
  await page.getByRole('button', { name: 'Start assigned session' }).click()
  for (let actor = 0; actor < 2; actor++) {
    await expect(page.getByText(/Q1 · Situation A · 1 of 1/)).toBeVisible()
    await page.getByRole('button', { name: 'Use a labeled fixture layout' }).click()
    await confirm(page, 'Lock preferred arrangement')
    await expect(page.locator('.grid-cell')).toHaveCount(4)
    await page.getByRole('button', { name: 'Fill remaining cells with fixture ratings' }).click()
    await confirm(page, 'Lock single-move ratings')
    await expect(page.getByRole('heading', { name: 'Arrangement 1 of 2', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Fill remaining layouts with fixture ratings' }).click()
    await confirm(page, 'Lock whole-layout ratings')
    if (actor === 0) {
      await expect(page.getByRole('button', { name: 'Continue with the assigned pair' })).toHaveCount(0)
      await page.getByRole('button', { name: 'Hand off for the second support set' }).click()
      await page.getByRole('button', { name: 'Act as Person B', exact: true }).click()
    }
  }
  await expect(page.getByText('Both people have completed their individual activities.')).toBeVisible()
  await page.getByRole('button', { name: 'Continue with the assigned pair' }).click()
  await expect(page.getByRole('heading', { name: 'Choose whose screen to open' })).toBeVisible()
})

test('opens every supervisor stage directly without writing or exporting a session', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    const original = indexedDB.open.bind(indexedDB)
    indexedDB.open = (name, version) => {
      if (location.search.includes('preview=1')) throw new Error('Preview attempted to open session storage')
      return original(name, version)
    }
  })
  await page.goto('./?preview=1')
  await expect(page).toHaveURL(/\/phase3-supervisor-demo\/\?preview=1$/)
  await expect(page.getByText('Supervisor Preview — Demonstration Only')).toBeVisible()
  const stage = (name: string) => page.getByRole('navigation', { name: 'Question stages' }).getByRole('button', { name, exact: true })
  for (const [roomId, roomName, file] of [
    ['study', 'Study area', '09-study-preview'], ['kitchen', 'Kitchen', '10-kitchen-preview'], ['living', 'Living area', '11-living-preview'],
  ]) {
    await page.getByRole('combobox', { name: 'Room', exact: true }).selectOption(roomId)
    await expect(page.locator(`.floorplan[data-room="${roomId}"] [data-object]`)).toHaveCount(5)
    await expect(page.locator('.furniture-art')).toHaveCount(5)
    await expect(page.getByText(`${roomName} layout`)).toBeVisible()
    await capture(page, file)
  }
  await page.getByLabel('Activity context').selectOption('C')
  await expect(page.getByText(/Your role is/)).toBeVisible()
  await page.getByRole('button', { name: 'Next stage' }).click()
  await expect(page.getByRole('table').locator('tbody td')).toHaveCount(25)
  await expect(page.getByRole('region', { name: 'Original arrangement' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Proposed arrangement' })).toBeVisible()
  await capture(page, '12-supervisor-grid')
  await stage('Q3').click()
  await expect(page.getByRole('heading', { name: 'Arrangement 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Arrangement 8', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Arrangement 8', exact: true })).toBeVisible()
  for (const [name, prompt] of [
    ['Q4a', 'Would you accept the entire room arranged like this'], ['Q4b', 'Which of these arrangements would you prefer'],
    ['Q4c', 'Discuss the alternatives. Which arrangement would you want'], ['Q4d', 'Would you accept the arrangement you agreed on'],
    ['Wave 3', 'Would you accept this arrangement for the shared task'],
  ]) {
    await stage(name).click()
    await expect(page.getByText(new RegExp(prompt))).toBeVisible()
    await page.getByLabel('Whose view?').selectOption('B')
  }
  await stage('Q4b').click()
  await expect(page.getByText(/Person B · Candidate A/)).toBeVisible()
  await stage('Q4c').click()
  await capture(page, '13-supervisor-joint')
  await page.getByRole('button', { name: 'Try constructing a new layout' }).click()
  await expect(page.getByRole('region', { name: 'Arrangement editor' })).toBeVisible()
  await stage('Q4d').click()
  await expect(page.getByText(/Example answer · 3 of 5/)).toBeVisible()
  await page.getByLabel('Shared task').selectOption('1')
  await expect(page.getByText(/no final arrangement to endorse/)).toBeVisible()
  await page.getByRole('button', { name: 'Next stage' }).click()
  await expect(page.getByRole('heading', { name: 'Proposal X', exact: true })).toBeVisible()
  await page.getByLabel('Example outputs').selectOption('abstention')
  await expect(page.getByRole('heading', { name: 'Proposal X', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Proposal Y', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Export|Research view|Lock/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Supervisor Preview — Demonstration Only')).toBeVisible()
  await page.getByRole('link', { name: 'Exit Preview' }).click()
  await expect(page.getByRole('button', { name: 'Begin demonstration' })).toBeVisible()
  expect(errors).toEqual([])
})

for (const id of ['kitchen', 'living'] as const) {
  test(`${id} user can inspect and place all five objects but must complete the normal task`, async ({ page }) => {
    const room = roomById(id)
    const layout = decodeCandidate(room, bankFor(room, 31415).references[1]).layout
    await setup(page)
    await page.getByRole('radio', { name: new RegExp(room.name) }).check()
    await page.getByRole('button', { name: 'Start assigned session' }).click()
    await expect(page.getByRole('button', { name: 'Lock preferred arrangement' })).toBeDisabled()
    const [largeObject, narrowDestination] = id === 'kitchen' ? ['Cutting board', 'Trolley'] : ['Blanket', 'TV stand']
    await page.getByRole('button', { name: `Select ${largeObject}`, exact: true }).click()
    await expect(page.getByRole('button', { name: `Place in ${narrowDestination}`, exact: true })).toHaveAttribute('aria-disabled', 'true')
    await expect(page.getByText(`${largeObject} does not fit in ${narrowDestination.toLowerCase()}.`, { exact: true })).toBeVisible()
    for (const object of room.objects) {
      const destination = room.destinations.find(item => item.id === layout[object.id])!
      await page.getByRole('button', { name: `Select ${object.name}`, exact: true }).click()
      await page.getByRole('button', { name: `Place in ${destination.name}`, exact: true }).click()
      await expect(page.locator(`[data-destination="${destination.id}"] [data-object="${object.id}"]`)).toBeVisible()
    }
    const storage = page.locator('.storage-inspection summary').first()
    await storage.click()
    await expect(storage.locator('..')).toHaveAttribute('open', '')
    await confirm(page, 'Lock preferred arrangement')
    await expect(page.getByRole('button', { name: 'Lock single-move ratings' })).toBeDisabled()
  })
}

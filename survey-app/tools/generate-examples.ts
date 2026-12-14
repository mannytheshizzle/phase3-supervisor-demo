import { mkdir, writeFile } from 'node:fs/promises'
import { assessmentExport, fitExport, sessionJsonSchema, toCsv } from '../src/domain/exports'
import { completeFixture } from '../tests/sessions'

const fixture = completeFixture()
const result = assessmentExport(fixture)
await mkdir('examples', { recursive: true })
await mkdir('schemas', { recursive: true })
const json = (path: string, value: unknown) => writeFile(path, JSON.stringify(value, null, 2) + '\n')
await Promise.all([
  json('schemas/session.schema.json', sessionJsonSchema),
  json('examples/demo-fixture-session.json', fixture),
  json('examples/demo-fixture-fit-only.json', fitExport(fixture)),
  json('examples/demo-fixture-metrics.json', result.metrics.map(row => ({ data_kind: fixture.data_kind, ...row }))),
  ...Object.entries(result.tables).map(([name, rows]) => writeFile(`examples/demo-fixture-${name}.csv`, toCsv(rows))),
])

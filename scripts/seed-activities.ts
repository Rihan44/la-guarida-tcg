// Generar SQL es determinista y no necesita conectarse a ningún proyecto.
import { readFile, writeFile } from 'node:fs/promises'
import { seed } from '../app/lib/seed'

const file = new URL('../supabase/seed.sql', import.meta.url)
const marker =
  '-- Actividades de prueba generadas por scripts/seed-activities.ts'
const src = await readFile(file, 'utf8')
const initial = src.split(marker)[0]!.trimEnd()
const activities = seed
  .filter((i) => i.kind === 'event' || i.kind === 'draw')
  .map(
    ({
      id,
      kind,
      title,
      description,
      game,
      date,
      stock,
      price,
      code,
      image,
    }) => ({
      id,
      kind,
      title,
      description,
      game,
      date,
      stock: kind === 'draw' ? 100 : stock,
      price,
      code,
      image,
    }),
  )
const payload = JSON.stringify(activities, null, 2).replaceAll("'", "''")
const generated =
  initial +
  '\n\n' +
  marker +
  '\n' +
  '-- Solo se cargan al inicializar un CMS nuevo. Se conservan las ediciones posteriores.\n' +
  "update shop.site set version=version+1,activities='\n" +
  payload +
  "\n'::jsonb\n" +
  "where singleton and version=1 and activities='[]'::jsonb;\n"
if (process.argv.includes('--check')) {
  if (src !== generated)
    throw new Error(
      'Actualiza las actividades con node --import tsx scripts/seed-activities.ts',
    )
} else {
  await writeFile(file, generated, 'utf8')
}

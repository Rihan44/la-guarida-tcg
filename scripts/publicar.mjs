/**
 * Primera publicación. Se genera una instantánea aislada en un directorio temporal:
 * ni el historial, ni el índice, ni las ramas locales viajan al repositorio público.
 * node scripts/publicar.mjs             → revisar el contenido
 * node scripts/publicar.mjs --publicar  → crear en la cuenta activa de gh y subir main
 */
import { spawnSync } from 'node:child_process'
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const temp = mkdtempSync(join(tmpdir(), 'guarida-git-'))
const publish = process.argv[2] === '--publicar'
const env = { ...process.env }
for (const name of Object.keys(env)) {
  if (/^(GIT_|GH_REPO$|GH_HOST$|GH_DEBUG$|GITHUB_REPOSITORY$)/.test(name)) delete env[name]
}
Object.assign(env, {
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
  GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1',
})

function run(tool, args, cwd = temp) {
  const result = spawnSync(tool, args, { cwd, env, encoding: 'utf8', timeout: 120_000 })
  if (result.error || result.status !== 0) {
    // No imprimir stderr de git/gh ni credenciales del entorno.
    if (result.error?.code === 'ENOENT') throw new Error('No se encuentra ' + tool + ' en PATH.')
    throw new Error(tool + ' ' + args[0] + ' no se completó.')
  }
  return result.stdout.trimEnd()
}

const allow = [
  /^(?:README\.md|AGENTS\.md|CLAUDE\.md|LICENSE(?:\.md)?|\.gitignore|\.env\.example|\.nvmrc|\.prettierrc(?:\.json)?|package(?:-lock)?\.json|tsconfig\.json|nuxt\.config\.ts|playwright\.config\.ts)$/,
  /^\.github\/workflows\/[\w.-]+\.ya?ml$/,
  /^(?:app|server|shared|tests|e2e|scripts)\/(?:[\w-]+\/)*[\w.\[\]-]+\.(?:ts|mjs|js|vue|css)$/,
  /^docs\/[\w-]+\.md$/,
  /^supabase\/(?:config\.toml|seed\.sql|migrations\/\d+_[\w-]+\.sql)$/,
  /^public\/fonts\/[\w-]+\.(?:woff2?|txt)$/,
  /^public\/art\/(?:modern|box|wood|pokemon|precon|dragon|paper|deck|pack|dice|hero|loot|magic|nauctis)\.webp$/,
  /^public\/robots\.txt$/,
]
const probableSecret = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:[sr]k_(?:test|live)_|whsec_|sb_secret_|gh[pousr]_|github_pat_|AKIA)[a-zA-Z0-9_-]{14,}/,
  /eyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}/,
  /(?:postgres(?:ql)?|https?):\/\/[^/\s:]+:[^/\s@]+@/i,
  /(?:SECRET|PRIVATE_KEY|PASSWORD|ACCESS_TOKEN|SERVICE_ROLE_KEY)\s*[:=]\s*['"][^'"\s]{12,}['"]/i,
]
function stage(file) {
  const path = join(root, file)
  if (relative(root, path) !== file || !allow.some(rx => rx.test(file))) {
    throw new Error('Fichero no previsto. Revisa la lista de publicación o .gitignore antes de seguir: ' + file)
  }
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.size > 5_000_000) throw new Error('Archivo especial o demasiado grande: ' + file)
  const bytes = readFileSync(path)
  if (!/\.(?:woff2?|webp)$/.test(file)) {
    const data = bytes.toString('utf8')
    if (data.includes('\0') || probableSecret.some(rx => rx.test(data))) {
      throw new Error('Posible secreto o formato no esperado en ' + file)
    }
    if (file === '.env.example' && data.split(/\r?\n/).some(line =>
      !/^(?:#.*|[A-Z_]+=|NUXT_PUBLIC_MODE=demo|SITE_URL=http:\/\/localhost:3000)?$/.test(line))) {
      throw new Error('La plantilla de entorno tiene valores inesperados.')
    }
  }
  mkdirSync(dirname(join(temp, file)), { recursive: true })
  writeFileSync(join(temp, file), bytes, { flag: 'wx' })
}

let created
try {
  if (process.argv.length > 2 && (!publish || process.argv.length !== 3)) {
    throw new Error('Uso: node scripts/publicar.mjs [--publicar]')
  }
  run('git', ['init', '--quiet', '--initial-branch=main'])
  // Índice vacío independiente. Incluso un .env previamente versionado queda ignorado.
  const files = run('git', ['--git-dir=' + join(temp, '.git'), '--work-tree=' + root,
    'ls-files', '--others', '--exclude-standard', '-z'], root).split('\0').filter(Boolean)
  for (const required of ['.gitignore', '.env.example', 'package.json', 'package-lock.json', 'nuxt.config.ts', 'scripts/publicar.mjs']) {
    if (!files.includes(required)) throw new Error('Falta el fichero requerido ' + required)
  }
  for (const file of files) stage(file)
  run('git', ['add', '--all', '--', '.'])
  const tree = run('git', ['write-tree'])
  console.log(files.join('\n'))
  console.log('Instantánea para GitHub: ' + tree + ' (' + files.length + ' archivos).')
  if (!publish) {
    console.log('Simulación local. Revisa los archivos, los derechos y tu cuenta en gh auth status.')
    console.log('Para crear la-guarida-tcg como repositorio PÚBLICO usa node scripts/publicar.mjs --publicar')
  } else {
    const owner = run('gh', ['api', 'user', '--jq', '.login'])
    if (!/^[A-Za-z0-9-]+$/.test(owner)) throw new Error('No se pudo determinar el usuario de GitHub.')
    const slug = owner + '/la-guarida-tcg'
    run('git', ['-c', 'user.name=' + owner, '-c', 'user.email=' + owner + '@users.noreply.github.com',
      '-c', 'core.hooksPath=/dev/null', 'commit', '-m', 'La Guarida TCG · Base Nuxt y Supabase en modo de prueba'])
    // La creación en GitHub es la única prueba de disponibilidad. Nunca continuar tras un error.
    console.log('Creando repositorio público ' + slug)
    run('gh', ['repo', 'create', slug, '--public', '--description', 'La Guarida TCG · Nuxt, Vue y Supabase'])
    created = 'https://github.com/' + slug
    run('git', ['-c', 'credential.helper=', '-c', 'credential.https://github.com.helper=!gh auth git-credential',
      'push', created + '.git', 'HEAD:refs/heads/main'])
    const sha = run('git', ['rev-parse', 'HEAD'])
    if (run('gh', ['api', 'repos/' + slug + '/commits/main', '--jq', '.sha']) !== sha) {
      throw new Error('No se pudo verificar el commit remoto.')
    }
    console.log('Publicado y verificado: ' + created)
    console.log('Clona el repositorio para continuar con su historial: gh repo clone ' + slug + ' guarida-github')
  }
} catch (error) {
  console.error(error.message)
  if (created) console.error('Comprueba ' + created + ' antes de continuar. No se borrará ni se forzará el repositorio.')
  else if (publish) console.error('Verifica gh auth status y que la-guarida-tcg esté disponible. No se sobrescriben repositorios.')
  process.exitCode = 1
} finally {
  rmSync(temp, { recursive: true, force: true })
}

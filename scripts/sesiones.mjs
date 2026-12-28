/** Desde el clon de coordinación, con Git y Node 24. Solo --preparar crea ramas.
 * Cada invocación por rol necesita su propia terminal interactiva y su propio UUID.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(dirname(dirname(fileURLToPath(import.meta.url))));
const roles = {
  comercio: { rama: 'feat/comercio-seguro', seccion: 'Claude 1 · Comercio y concurrencia' },
  logistica: { rama: 'feat/logistica-pergaminos', seccion: 'Claude 2 · Logística y experiencia móvil' },
};
const modo = process.argv[2];
const uso = 'node scripts/sesiones.mjs --preparar | comercio | logistica';
function fail(message) {
  throw new Error(message);
}
function git(cwd, ...args) {
  const cmd = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 20000 });
  if (cmd.status !== 0)
    fail('No se pudo ejecutar git ' + args[0] + ' en ' + cwd + '. Comprueba la rama y el clon.');
  return cmd.stdout.trim();
}
const common = (dir) => realpathSync(resolve(dir, git(dir, 'rev-parse', '--git-common-dir')));
const destino = (rol) => join(dirname(root), 'guarida-' + rol);
function revisar(rol) {
  const dir = destino(rol);
  if (
    !existsSync(dir) ||
    lstatSync(dir).isSymbolicLink() ||
    realpathSync(dir) !== dir ||
    realpathSync(git(dir, 'rev-parse', '--show-toplevel')) !== dir ||
    common(dir) !== common(root) ||
    git(dir, 'branch', '--show-current') !== roles[rol].rama
  ) {
    fail('Directorio ausente, ajeno o de otra rama. Revisa git worktree list y ' + dir);
  }
  if (
    git(dir, 'status', '--porcelain') ||
    readdirSync(dir).some((f) => /^\.env/.test(f) && f !== '.env.example') ||
    ['public/cartas', 'public/art/local.webp', 'public/valle.mp3'].some((f) => existsSync(join(dir, f)))
  ) {
    fail('Revisa cambios o material privado antes de iniciar una sesión en ' + dir);
  }
  return dir;
}
function preparar() {
  const base = git(root, 'rev-parse', '--verify', 'refs/remotes/origin/develop^{commit}');
  for (const [rol, spec] of Object.entries(roles)) {
    const dir = destino(rol);
    if (!existsSync(dir)) {
      if (
        git(root, 'branch', '--list', spec.rama) ||
        git(root, 'branch', '-r', '--list', 'origin/' + spec.rama)
      ) {
        fail('La rama ya existe. Examina su trabajo antes de reutilizarla: ' + spec.rama);
      }
      git(root, 'worktree', 'add', '-b', spec.rama, dir, base);
    }
    revisar(rol);
    if (git(dir, 'rev-parse', 'HEAD') !== base)
      fail('La carpeta contiene otra revisión. Consérvala y revisa ' + dir);
    console.log(rol, dir, spec.rama, base);
  }
  console.log('Carpetas preparadas. Aún no se ha iniciado ninguna sesión.');
}
function iniciar(rol) {
  const dir = revisar(rol);
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    fail('Usa una terminal interactiva independiente por rol.');
  if (git(dir, 'rev-parse', 'HEAD') !== git(root, 'rev-parse', 'refs/remotes/origin/develop')) {
    fail('La base ha cambiado. Revisa la rama sin descartar trabajo.');
  }
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (
      /^(STRIPE_|SUPABASE_|NUXT_|PG|DATABASE_URL|SQL_TEST_|GH_|GITHUB_|RECONCILE_|AWS_|NPM_TOKEN|CORREOS_|GIT_)/.test(
        k,
      )
    )
      delete env[k];
  }
  const check = (args, stdio = 'ignore') =>
    spawnSync('claude', args, { cwd: dir, env, stdio, encoding: 'utf8', timeout: 15000 });
  const help = check(['--help'], 'pipe');
  if (
    help.status !== 0 ||
    !help.stdout.includes('--session-id') ||
    !help.stdout.includes('--permission-mode')
  ) {
    fail('Comprueba la instalación de Claude Code y la compatibilidad con --session-id y --permission-mode.');
  }
  if (check(['auth', 'status']).status !== 0)
    fail('Completa el inicio de sesión de Claude Code en tu terminal antes de continuar.');
  const id = randomUUID();
  const tarea =
    'Lee AGENTS.md, CLAUDE.md y docs/CODEX.md. Tu rol exclusivo es «' +
    roles[rol].seccion +
    '». ' +
    'No ejecutes el arranque de Codex ni crees otros agentes. Confirma rol, carpeta, rama y HEAD antes de editar. ' +
    'Empieza por la primera tarea asignada con pruebas que reproduzcan el riesgo. Mantén el diseño aprobado. ' +
    'Trabaja solo en tu carpeta y rutas asignadas. No accedas a credenciales ni datos reales. No publiques. ' +
    'Detente antes de modificar contratos compartidos. Entrega commit local, pruebas, riesgos y reversión al coordinador.';
  console.log('Iniciando', rol, id, dir);
  const p = spawnSync('claude', ['--session-id', id, '--permission-mode', 'default', tarea], {
    cwd: dir,
    env,
    stdio: 'inherit',
  });
  if (p.status !== 0) fail('La sesión terminó con un error. Verifica el resultado en esa terminal.');
}
try {
  if (process.argv.length !== 3 || (modo !== '--preparar' && !Object.hasOwn(roles, modo))) fail(uso);
  if (
    !/^(?:https:\/\/github\.com\/|git@github\.com:)Rihan44\/la-guarida-tcg(?:\.git)?$/i.test(
      git(root, 'remote', 'get-url', 'origin'),
    )
  )
    fail('Se esperaba el clon de Rihan44/la-guarida-tcg.');
  if (modo === '--preparar') preparar();
  else iniciar(modo);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}

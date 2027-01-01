'use strict'
// Run test files in separate Node processes with bounded concurrency.
const os = require('node:os')
const { spawn, spawnSync } = require('node:child_process')

const windows = process.platform === 'win32'
const active = new Set()

function signal(child, name) {
  if (!child.pid) return
  if (windows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try { process.kill(-child.pid, name) } catch { child.kill(name) }
}

function interrupt(name) {
  for (const child of active) signal(child, 'SIGTERM')
  setTimeout(() => {
    for (const child of active) signal(child, 'SIGKILL')
    process.exit(name === 'SIGINT' ? 130 : 143)
  }, active.size ? 500 : 0)
}

function cores() {
  return os.availableParallelism?.() || os.cpus().length || 1
}

// Output is buffered so that concurrent files never interleave.
function runFile(file, { cwd, env = process.env, timeout, args = [] }) {
  return new Promise(resolve => {
    const start = Date.now(), chunks = []
    let timedOut = false, done = false, hard, grace
    const child = spawn(process.execPath, [file, ...args], {
      cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: !windows, windowsHide: true
    })
    active.add(child)
    child.stdout.on('data', chunk => chunks.push(chunk))
    child.stderr.on('data', chunk => chunks.push(chunk))
    const timer = setTimeout(() => {
      timedOut = true
      // Playwright closes its browser on SIGTERM.
      signal(child, 'SIGTERM')
      hard = setTimeout(() => signal(child, 'SIGKILL'), 3000)
    }, timeout)
    function finish(code, how) {
      if (done) return
      done = true
      clearTimeout(timer); clearTimeout(hard); clearTimeout(grace)
      if (timedOut && !windows) signal(child, 'SIGKILL')
      active.delete(child)
      child.stdout.destroy(); child.stderr.destroy()
      let output = Buffer.concat(chunks).toString('utf8')
      if (output && !output.endsWith('\n')) output += '\n'
      if (timedOut) output += 'Timed out after ' + timeout / 1000 + ' s\n'
      else if (how) output += 'Terminated by ' + how + '\n'
      resolve({ file, ok: !timedOut && code === 0, timedOut, output, seconds: (Date.now() - start) / 1000 })
    }
    child.on('error', error => { chunks.push(Buffer.from(error.message + '\n')); finish(1) })
    child.on('close', finish)
    // A stray grandchild can hold the pipes open after the test exits.
    child.on('exit', (code, how) => { grace = setTimeout(() => finish(code, how), 2000) })
  })
}

async function pool(items, jobs, work) {
  const queue = [...items]
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', interrupt)
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      while (queue.length) await work(queue.shift())
    }))
  } finally {
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', interrupt)
  }
}

// Parse --name value and --name=value. Unknown flags are rejected.
function options(argv, defaults, flags = []) {
  const result = { ...defaults, rest: [] }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) { result.rest.push(arg); continue }
    const [name, inline] = arg.slice(2).split(/=(.*)/s)
    if (flags.includes(name)) { result[name] = true; continue }
    if (!Object.hasOwn(defaults, name)) throw Error('Unknown option --' + name)
    const value = inline ?? argv[++i]
    if (value === undefined) throw Error('Missing value for --' + name)
    if (typeof defaults[name] === 'number') {
      const number = Number(value)
      if (!Number.isFinite(number) || number < 0 || (number === 0 && name !== 'retries'))
        throw Error('Invalid value for --' + name + ': ' + value)
      result[name] = number
    } else result[name] = value
  }
  return result
}

module.exports = { runFile, pool, cores, options }

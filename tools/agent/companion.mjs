// The workbench is the document owner. This process cannot commit an edit.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tools, validCall } from './tools.mjs'

const fail = (code, message) => ({ok:false, code, message})
const reply = (body, status=200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}})
const same = (a,b) => {
  const x = Buffer.from(a || ''), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x,y)
}
const coded = (code, message) => Object.assign(Error(message), {code})
const loadAssistant = async options => (await import('./omp.mjs')).createAssistant(options)

export const defaultLimits = {startupMs:60000, turnMs:300000, toolCalls:40, stopMs:10000, closeMs:3000}

// Provider errors can carry keys, local paths and prompt text.
// Only these fixed messages reach the browser or the log.
const failures = {
  NOT_INSTALLED:'OMP is not installed. Run bun install in tools/agent, then reconnect.',
  THINKING_LEVEL:'OMP could not use GFEM_OMP_THINKING. Choose a supported level or unset it and restart the companion.',
  MODEL_UNAVAILABLE:'OMP could not find the model in GFEM_OMP_MODEL. Set it to an exact provider/model ID and restart the companion.',
  NO_MODEL:'OMP found no signed-in provider. Run /login in OMP, then reconnect.',
  NO_CREDENTIALS:'OMP has no sign-in for this provider. Run /login in OMP, then reconnect.',
  USAGE_LIMIT:'The usage limit for this OMP model is reached. Wait or choose another model with GFEM_OMP_MODEL.',
  STARTUP_TIMEOUT:'OMP took too long to start. Check your network and provider settings, then reconnect.',
  TEMP_DIR:'The companion could not create a temporary folder. Check disk space and permissions.',
  MODEL_CHANGED:'OMP tried to switch to a different model. Reconnect to confirm the model again.',
  STARTUP:'OMP could not start. Check the companion installation and provider settings.',
  PROMPT:'OMP could not finish the turn. Check your provider, model and credentials.'
}
function classify(e, fallback) {
  if (typeof e?.code === 'string' && Object.hasOwn(failures,e.code)) return e.code
  const text = String(e?.message || '')
  if (fallback === 'STARTUP' && (e?.code === 'ERR_MODULE_NOT_FOUND' || e?.code === 'MODULE_NOT_FOUND' ||
    /Cannot find (package|module)/.test(text))) return 'NOT_INSTALLED'
  if (/No API key (found )?for/.test(text)) return 'NO_CREDENTIALS'
  if (/Usage (depleted|reserve reached) for/.test(text)) return 'USAGE_LIMIT'
  return fallback
}
function report(stage, e, fallback) {
  const code = classify(e,fallback)
  const name = /^[A-Za-z]{1,40}$/.test(e?.name) ? e.name : 'Error'
  console.error('GFEM assistant failed at', stage, code, name)
  return failures[code]
}
// Resolves false when the work outlasts the limit. Late failures are ignored.
function within(work, ms) {
  let timer
  const late = new Promise(resolve => { timer = setTimeout(resolve,ms,false) })
  return Promise.race([Promise.resolve().then(work).catch(()=>{}).then(()=>true),late]).finally(()=>clearTimeout(timer))
}
const duration = ms => ms >= 60000 ? Math.round(ms/60000)+'-minute' : Math.ceil(ms/1000)+'-second'

// createAssistant and limits are injectable for tests only. server.mjs never sets them.
export function startCompanion({port, externalKey='', html, createAssistant=loadAssistant, limits={}}) {
  if (!Number.isInteger(port) || port !== 0 && (port < 1024 || port > 65535)) throw Error('Invalid GFEM_AGENT_PORT')
  if (externalKey && !/^[a-zA-Z0-9_-]{32,128}$/.test(externalKey))
    throw Error('Use a random GFEM_MCP_TOKEN of 32–128 URL-safe characters.')
  const {startupMs,turnMs,toolCalls,stopMs,closeMs} = {...defaultLimits,...limits}
  let host, origin
  const pairKey = randomBytes(32).toString('hex')
  let active = null, closing = null
  const pending = new Map()
  const folders = new Set(), releases = new Set()
  function removeFolder(dir) {
    if (!folders.delete(dir)) return
    try { rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:50}) }
    catch (e) { console.error('GFEM assistant could not remove a temporary folder', e?.code || 'Error') }
  }
  function send(ws, data) {
    if (ws !== active) return false
    return ws.send(JSON.stringify(data)) !== 0
  }
  function dropRequests(ws, source) {
    for (const [id, req] of pending) {
      if (req.ws === ws && (!source || source === req.source))
        req.finish(fail('CANCELLED','Request cancelled. Check review status before retrying.'))
    }
  }
  function call(ws, source, name, args, turnId) {
    if (!ws || ws !== active || (source === 'mcp' && !ws.data.external))
      return fail('DISCONNECTED','Pair a workbench and enable MCP access in its Assistant panel.')
    if (source === 'omp' && (!turnId || ws.data.turn !== turnId || ws.data.cancelled))
      return fail('CANCELLED','This turn is no longer active.')
    if (source === 'omp' && ++ws.data.calls > toolCalls) {
      stop(ws,'OMP reached the limit of '+toolCalls+' tool calls for one turn. Ask a narrower question.')
      return fail('LIMIT','Too many tool calls in this turn.')
    }
    if (!validCall(name,args) || source === 'mcp' && name === 'stage_geometry')
      return fail('INVALID_TOOL','Unknown tool or invalid arguments.')
    if (pending.size >= 8 || JSON.stringify(args).length > 32000)
      return fail('LIMIT','Too many requests or too much input.')
    const id = crypto.randomUUID()
    return new Promise(resolve => {
      const timer = setTimeout(() => finish(fail('TIMEOUT','No response. Check review status before retrying.')), 15000)
      function finish(result) {
        clearTimeout(timer)
        pending.delete(id)
        resolve(result)
      }
      pending.set(id, {ws, source, finish})
      if (!send(ws, {type:'call',id,source,name,args,turnId}))
        finish(fail('DISCONNECTED','Workbench disconnected.'))
    })
  }

  // The model is resolved when the browser pairs, before any prompt is accepted.
  async function start(ws) {
    const s = ws.data
    let timer
    try {
      try { s.cwd = mkdtempSync(join(tmpdir(),'gfem-omp-')) } catch { throw coded('TEMP_DIR','No temporary folder.') }
      folders.add(s.cwd)
      const cwd = s.cwd
      s.starting = (async () => {
        const session = await createAssistant({
          cwd, tools, invoke: (name,args) => call(ws,'omp',name,args,s.turn),
          emit: event => { if (s.turn && !s.cancelled) send(ws,{...event,turnId:s.turn}) }
        })
        // A session that arrives after close or timeout must not survive.
        if (s.released || s.failure) {
          await within(()=>session.dispose(),closeMs)
          try { rmSync(cwd,{recursive:true,force:true}) } catch {}
          return null
        }
        return session
      })()
      const late = new Promise((_,reject) => { timer = setTimeout(()=>reject(coded('STARTUP_TIMEOUT','Startup timed out.')),startupMs) })
      const session = await Promise.race([s.starting,late])
      if (!session) return
      s.session = session
      const {provider,model} = session
      if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model)
        throw coded('NO_MODEL','No model.')
      s.model = provider+'/'+model
      send(ws,{type:'model',provider,model,images:!!session.supportsImages})
    } catch (e) {
      if (s.released) return
      s.failure = report('startup',e,'STARTUP')
      send(ws,{type:'model',error:s.failure})
      await discard(s)
    } finally { clearTimeout(timer) }
  }
  async function discard(s) {
    const session = s.session
    s.session = s.model = null
    if (session) {
      await within(()=>session.abort(),closeMs)
      await within(()=>session.dispose(),closeMs)
    } else if (s.starting && !s.failure) await within(()=>s.starting,closeMs)
    if (s.cwd) removeFolder(s.cwd)
  }
  function release(ws) {
    const s = ws.data
    if (s.released) return s.released
    s.cancelled = true
    clearTimeout(s.deadline)
    clearTimeout(s.grace)
    dropRequests(ws)
    s.released = discard(s).finally(()=>releases.delete(s.released))
    releases.add(s.released)
    return s.released
  }

  function stop(ws, limit) {
    const s = ws.data
    if (!s.turn || s.cancelled) return
    s.cancelled = true
    s.limit = limit
    dropRequests(ws,'omp')
    void Promise.resolve().then(()=>s.session?.abort()).catch(()=>{})
    // A session that ignores abort cannot safely take another turn.
    s.grace = setTimeout(() => {
      send(ws,{type:'error',turnId:s.turn,text:(limit ? limit+' ' : '')+'OMP did not stop in time. Reconnect to continue.'})
      s.stuck = true
      ws.close(1011,'Turn did not stop')
    },stopMs)
  }

  async function prompt(ws, {turnId, text, context, images=[], model}) {
    const s = ws.data
    const reject = t => send(ws, {type:'error',turnId,text:t,rejected:true})
    if (s.turn) return reject('Wait for the previous turn to finish.')
    if (!s.model) return reject(s.failure || 'Wait for OMP to show its provider and model.')
    if (model !== s.model) return reject('Confirm the provider and model shown in the panel, or reconnect.')
    if (typeof turnId !== 'string' || !turnId || typeof text !== 'string' || !text.trim() || text.length > 8000)
      return reject('Send a question of up to 8,000 characters.')
    if (!Array.isArray(images) || images.length > 3 || images.some(i =>
      i?.type !== 'image' || i.mimeType !== 'image/jpeg' || typeof i.data !== 'string' ||
      i.data.length > 2*1024*1024 || i.data.length%4 || !i.data.startsWith('/9j/') || /[^A-Za-z0-9+/=]/.test(i.data)))
      return reject('Invalid reference images. Attach up to three images.')
    if (images.length && !s.session.supportsImages) return reject('Choose an OMP model with image input and reconnect.')
    s.turn = turnId
    s.cancelled = false
    s.limit = null
    s.calls = 0
    s.deadline = setTimeout(() => stop(ws,'OMP reached the '+duration(turnMs)+' limit for one turn. Ask a narrower question.'),turnMs)
    let error
    try {
      await s.session.prompt(text,context,images.map(({data})=>({type:'image',mimeType:'image/jpeg',data})))
    } catch (e) {
      if (!s.cancelled) error = report('prompt',e,'PROMPT')
    }
    if (s.stuck || s.released) return
    clearTimeout(s.deadline)
    clearTimeout(s.grace)
    dropRequests(ws,'omp')
    // Clear the turn before announcing its end so an immediate follow-up is accepted.
    s.turn = null
    error ||= s.limit
    send(ws, error ? {type:'error',turnId,text:error} : {type:'done',turnId})
  }

  const server = Bun.serve({
    hostname:'127.0.0.1', port, maxRequestBodySize:65536, idleTimeout:30,
    async fetch(req, server) {
      const path = new URL(req.url).pathname
      if (req.headers.get('host') !== host) return new Response(null,{status:403})
      if (req.method === 'GET' && path === '/') {
        return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8',
          'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
          'X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'; object-src 'none'"}})
      }
      if (req.method === 'GET' && path === '/agent/ws') {
        const protocol = req.headers.get('sec-websocket-protocol')
        if (active || closing || req.headers.get('origin') !== origin || !same(protocol,pairKey))
          return new Response(null,{status:403})
        if (server.upgrade(req,{headers:{'Sec-WebSocket-Protocol':pairKey}, data:{external:false}})) return
        return new Response(null,{status:400})
      }
      if (req.method === 'POST' && path === '/agent/tool') {
        if (!externalKey || req.headers.has('origin') || !same(req.headers.get('authorization'),'Bearer '+externalKey))
          return reply(fail('ACCESS_DENIED','Invalid or missing MCP access token.'),403)
        let body
        try { body = await req.json() } catch { return reply(fail('INVALID_INPUT','Expected JSON.'),400) }
        return reply(await call(active,'mcp',body?.name,body?.args))
      }
      return new Response(null,{status:404})
    },
    websocket:{
      maxPayloadLength:7*1024*1024, idleTimeout:0,
      open(ws) {
        if (active) return ws.close(1008,'Already paired')
        active = ws
        send(ws,{type:'ready',mcpAvailable:!!externalKey})
        void start(ws)
      },
      message(ws, raw) {
        if (ws !== active || typeof raw !== 'string') return
        let msg
        try { msg = JSON.parse(raw) } catch { return ws.close(1003) }
        if (msg?.type === 'reply') {
          const q = pending.get(msg.id)
          if (q?.ws === ws) q.finish(msg.result)
        } else if (msg?.type === 'external') {
          ws.data.external = !!externalKey && msg.enabled === true
          if (!ws.data.external) dropRequests(ws,'mcp')
        } else if (msg?.type === 'prompt') void prompt(ws,msg)
        else if (msg?.type === 'abort') stop(ws)
      },
      close(ws) {
        if (ws !== active) return
        active = null
        void release(ws)
      }
    }
  })
  host = '127.0.0.1:' + server.port
  origin = 'http://' + host
  return {
    origin, url:origin+'/#assistant='+pairKey,
    // Synchronous last resort for process exit.
    removeFolders() { for (const dir of [...folders]) removeFolder(dir) },
    close() {
      return closing ??= (async () => {
        const ws = active
        active = null
        if (ws) { void release(ws); ws.close(1001,'Companion stopped') }
        await Promise.all(releases)
        for (const dir of [...folders]) removeFolder(dir)
        await server.stop(true)
      })()
    }
  }
}

// Ctrl+C, termination and a closed terminal all release the temporary folders.
export function closeOnSignals(companion) {
  process.on('exit', () => companion.removeFolders())
  for (const signal of ['SIGINT','SIGTERM','SIGHUP'])
    process.on(signal, () => { companion.close().catch(()=>{}).finally(() => process.exit(0)) })
}

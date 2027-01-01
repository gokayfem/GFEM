// The workbench is the document owner. This process cannot commit an edit.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../../scripts/build-web.js'
import { tools, validCall } from './tools.mjs'

const port = Number(process.env.GFEM_AGENT_PORT || 43127)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid GFEM_AGENT_PORT')
const host = '127.0.0.1:' + port
const origin = 'http://' + host
const pairKey = randomBytes(32).toString('hex')
const externalKey = process.env.GFEM_MCP_TOKEN || ''
if (externalKey && !/^[a-zA-Z0-9_-]{32,128}$/.test(externalKey))
  throw Error('Use a random GFEM_MCP_TOKEN of 32–128 URL-safe characters.')
const html = build()
const fail = (code, message) => ({ok:false, code, message})
const reply = (body, status=200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}})
const same = (a,b) => {
  const x = Buffer.from(a || ''), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x,y)
}
let active = null
const pending = new Map()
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
  if (!validCall(name,args))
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

async function prompt(ws, {turnId, text, context, images=[]}) {
  const s = ws.data
  const error = t => send(ws, {type:'error',turnId,text:t})
  if (s.turn) return error('Wait for the previous turn to finish.')
  if (typeof turnId !== 'string' || typeof text !== 'string' || !text.trim() || text.length > 8000)
    return error('Send a question of up to 8,000 characters.')
  if (!Array.isArray(images) || images.length > 3 || images.some(i =>
    i?.type !== 'image' || i.mimeType !== 'image/jpeg' || typeof i.data !== 'string' ||
    i.data.length > 2*1024*1024 || i.data.length%4 || !i.data.startsWith('/9j/') || /[^A-Za-z0-9+/=]/.test(i.data)))
    return error('Invalid reference images. Attach up to three images.')
  s.turn = turnId
  s.cancelled = false
  try {
    if (!s.session) {
      const {createAssistant} = await import('./omp.mjs')
      if (ws !== active || s.cancelled) return
      s.session = await createAssistant({
        cwd: s.cwd ??= mkdtempSync(join(tmpdir(),'gfem-omp-')),
        tools, invoke: (name,args) => call(ws,'omp',name,args,s.turn),
        emit: event => { if (s.turn && !s.cancelled) send(ws,{...event,turnId:s.turn}) }
      })
    }
    if (ws !== active) { await s.session.dispose(); return }
    if (images.length && !s.session.supportsImages) return error('Choose an OMP model with image input and reconnect.')
    if (!s.cancelled) await s.session.prompt(text,context,images.map(({data})=>({type:'image',mimeType:'image/jpeg',data})))
    send(ws,{type:'done',turnId})
  } catch (e) {
    if (s.cancelled) send(ws,{type:'done',turnId})
    else error(s.session ? 'OMP could not finish the turn. Check your provider, model and credentials.'
      : 'OMP could not start. Check the companion installation and provider settings.')
    // Provider errors can carry keys, local paths and prompt text.
    console.error('GFEM assistant failed at', s.session ? 'prompt' : 'startup', e?.name || 'Error')
  } finally {
    s.turn = null
  }
}

Bun.serve({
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
      if (active || req.headers.get('origin') !== origin || !same(protocol,pairKey))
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
      else if (msg?.type === 'abort' && ws.data.turn) {
        ws.data.cancelled = true
        dropRequests(ws,'omp')
        void ws.data.session?.abort().catch(()=>{})
      }
    },
    close(ws) {
      if (ws !== active) return
      active = null
      dropRequests(ws)
      const s = ws.data
      s.cancelled = true
      if (s.session) void s.session.abort().catch(()=>{}).then(()=>s.session.dispose()).catch(()=>{})
    }
  }
})
console.log('Open this private URL in one window. Keep the fragment secret.\n'+origin+'/#assistant='+pairKey)
console.log(externalKey ? 'MCP requires Allow MCP in the paired workbench title bar.' : 'MCP is off. Set GFEM_MCP_TOKEN before launch to enable pairing.')

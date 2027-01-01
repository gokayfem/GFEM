'use strict'
const assert=require('node:assert/strict')
const {prepare,solve,session}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const advanced=require('../../src/models/advanced-examples')
const modes=require('../../src/studies/sparse-modes')
const rt=require('../../src/solver/wasm-runtime')()

// Count live Wasm handles and the solves that used them.
function tracked(limit=Infinity){
 const t={live:0,peak:0,allocated:0,resident:0,copied:0}
 t.alloc=a=>{
  if(t.allocated>=limit)throw RangeError('GFEM allocation failed')
  const h=rt.alloc(a)
  let open=true
  t.allocated++;t.peak=Math.max(t.peak,++t.live)
  h.dispose=(dispose=>()=>{if(open){open=false;t.live--}dispose()})(h.dispose)
  return h
 }
 t.call=(name,...args)=>{
  if(['gfem_rhs','gfem_sparse_solve','gfem_sparse_multi'].includes(name))
   t[ArrayBuffer.isView(args[0])?'copied':'resident']++
  return rt.call(name,...args)
 }
 return t
}
const plain={call:rt.call}
function factor(model,engine,scale=1){
 const ctx=prepare(model,engine)
 const f=ctx.build(ctx.cells.map(c=>c.local.k.map(v=>v*scale)))
 const rhs=ctx.f.map((v,i)=>v+ctx.b[i]+(i%7)*.25)
 return {f,ctx,run:(k=1)=>f.solve(rhs.map(v=>v*k),ctx.d)}
}

const hex=example('Hex8')
hex.supports[0].values[0]=.001
for(const model of [{...hex,solver:'band'},{...hex,solver:'sparse'},advanced.arm]){
 const t=tracked(),a=factor(model,t),b=factor(model,plain)
 assert.deepEqual(a.run(),b.run())
 assert.equal(t.allocated,0,'A single solve needs no resident copy')
 for(const k of [2,-1,.5])assert.deepEqual(a.run(k),b.run(k))
 assert.equal(t.resident,3)
 assert.equal(t.copied,1)
 assert.equal(t.allocated,t.live)
 assert(t.live>0)
 if(a.f.columns){
  const batch=[[[0,1],[5,-2]],[[7,3]]]
  assert.deepEqual(a.f.columns(batch),b.f.columns(batch))
  assert.equal(t.resident,4)
 }
 // A rejected solve leaves the factor usable.
 assert.throws(()=>a.run(NaN))
 assert.deepEqual(a.run(3),b.run(3))
 a.f.dispose();a.f.dispose()
 assert.equal(t.live,0)
 assert.deepEqual(a.run(4),b.run(4))
 a.f.dispose()
 assert.equal(t.live,0)
}

// Abandoned factors are evicted, and an evicted factor still solves.
{
 const t=tracked(),model={...hex,solver:'sparse'},all=[]
 for(let i=1;i<=10;i++){
  const a=factor(model,t,i)
  a.run();a.run()
  all.push(a)
 }
 assert(t.peak>0&&t.peak<=12,'Resident factors are bounded')
 assert.equal(t.live,t.peak)
 const before=t.allocated
 assert.deepEqual(all[0].run(2),factor(model,plain,1).run(2))
 assert(t.allocated>before)
 for(const a of all)a.f.dispose()
 assert.equal(t.live,0)
}

// A failed upload releases partial storage and falls back to copying.
{
 const t=tracked(2),model={...hex,solver:'band'},a=factor(model,t),b=factor(model,plain)
 a.run()
 assert.deepEqual(a.run(2),b.run(2))
 assert.equal(t.live,0)
 assert.equal(t.resident,0)
}

// Every solver variant can be disposed.
for(const solver of ['pcg','pcg-mg'])factor({...hex,solver}).f.dispose()
factor({...advanced.arm,solver:'multiplier'}).f.dispose()

// Analyses that reuse a factor release it when they finish.
const contact=require('../../src/models/contact-examples')
for(const model of [advanced.pulse,{...advanced.pulse,solver:'sparse'},contact.twoLoads()]){
 const t=tracked()
 assert.deepEqual(solve(model,t),solve(model,plain))
 assert(t.resident>0,model.name)
 assert.equal(t.live,0,model.name)
}
{
 const t=tracked(),{model,options}=modes.example()
 assert.deepEqual(modes.run(model,options,t),modes.run(model,options,plain))
 assert(t.resident>0)
 assert.equal(t.live,0)
}
{
 const t=tracked(),cache=session(t),model={...example('Hex8'),solver:'sparse'}
 cache.solve(model)
 assert.deepEqual(cache.solve(model),solve(model,plain))
 assert(t.live>0)
 cache.clear()
 assert.equal(t.live,0)
 cache.solve(model);cache.solve(model)
 cache.solve({...model,solver:'band'})
 assert.equal(t.live,0)
}
console.log('Resident factors passed parity, eviction, disposal and fallback checks.')

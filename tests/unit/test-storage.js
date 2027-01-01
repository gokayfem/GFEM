'use strict'
const assert=require('node:assert/strict')
const S=require('../../web/ui/storage')

function backends(quota=100){
 const data=new Map(),rows=new Map()
 const local={
  getItem:k=>data.get(k)??null,
  setItem(k,v){
   const used=[...data].reduce((n,[key,val])=>n+(key===k?0:val.length),0)
   if(used+v.length>quota)throw Error('QuotaExceededError')
   data.set(k,v)
  },
  removeItem:k=>data.delete(k)
 }
 const db={
  fail:false,
  get:async k=>structuredClone(rows.get(k)),
  async put(k,v){if(db.fail)throw Error('full');rows.set(k,structuredClone(v))},
  remove:async k=>{rows.delete(k)},
  async swap(k,expected,v){
   if((rows.get(k)?.token??null)!==expected)throw Object.assign(Error('conflict'),{conflict:true})
   rows.set(k,structuredClone(v))
  }
 }
 const slot=(o={})=>S.slot({key:'k',local:()=>local,db,...o})
 return {data,rows,db,slot}
}
const read=async s=>{const r=s.load();return r.pending?r.pending:r.text}

;(async()=>{
 const {data,rows,db,slot}=backends()
 const a=slot()
 assert.deepEqual(a.load(),{text:null})
 assert.equal(a.write('small'),true)
 assert.equal(data.get('k'),'small')
 assert.deepEqual(slot().load(),{text:'small'})

 // Oversized values spill and leave a marker.
 const big='x'.repeat(500)
 assert.equal(await a.write(big),true)
 assert(S.marked(data.get('k')))
 const b=slot()
 assert.equal(await read(b),big)

 // Writes issued during a spill settle on the last value.
 const first=a.write(big+'1');a.write(big+'2');a.write(big+'3')
 assert(a.busy)
 await first
 assert(!a.busy)
 assert.equal(await read(slot()),big+'3')

 // The stale tab is refused.
 assert(b.stale())
 assert.throws(()=>b.write('mine'),e=>e.conflict)

 // A failed spill keeps the committed copy.
 db.fail=true
 await assert.rejects(a.write(big+'4'))
 db.fail=false
 assert.equal(await read(slot()),big+'3')

 // Shrinking returns to localStorage and frees the spilled copy.
 assert.equal(a.write('tiny'),true)
 await null
 assert(!rows.has('k'))

 // A conflict during a spill is detected.
 const racing=a.write(big)
 data.set('k','other')
 await assert.rejects(racing,e=>e.conflict)
 assert.equal(data.get('k'),'other')

 // Missing spilled data is reported.
 data.set('k','gfem-idb:gone')
 await assert.rejects(read(slot()),e=>e.missing)

 // Without localStorage, IndexedDB alone still detects conflicts.
 const blocked={local:()=>{throw Error('denied')}}
 const c=slot({...blocked,key:'d'}),d=slot({...blocked,key:'d'})
 assert.equal(await read(c),null);assert.equal(await read(d),null)
 await c.write('one')
 await assert.rejects(d.write('two'),e=>e.conflict)
 assert.equal(await read(slot({...blocked,key:'d'})),'one')

 // Recovery slots honor a size limit and can be cleared mid-write.
 const r=slot({key:'r',limit:10,guard:false})
 r.load()
 const pending=r.write('longer than ten')
 await r.clear();await pending
 assert.equal(await read(slot({key:'r'})),null)

 const target=new EventTarget()
 const unsaved=S.guard(target)
 const warns=()=>{const e=new Event('beforeunload',{cancelable:true});target.dispatchEvent(e);return e.defaultPrevented}
 assert(!warns())
 unsaved('a',true);unsaved('b',true);unsaved('a',false)
 assert(warns())
 unsaved('b',false)
 assert(!warns())
 await assert.rejects(S.indexed(undefined).get('k'))
 console.log('Storage spill, conflict detection and unload guard passed.')
})().catch(e=>{console.error(e);process.exitCode=1})

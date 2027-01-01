'use strict'
const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const toNative=require('../../src/io/case')
const {solve,preset}=require('../../src/models/model')

// Exact layout of a one-cell deck.
const X=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,(i>>2)&1])
const fix=Uint32Array.from({length:24},(_,i)=>+(i<3))
const prescribed=Float64Array.from({length:24},(_,i)=>i===0?.5:0)
const f=X.map((_,i)=>[i,0,-2])
const deck={m:{X,H:[[0,1,2,3,4,5,6,7]],material:[[70000,.3,0,2.7e-9]]},fix,prescribed,f}
const text=toNative(null,deck)
assert(text.endsWith('\n'))
const lines=text.trimEnd().split('\n')
assert.equal(lines.length,1+8+1+24)
assert.equal(lines[0],'GFEM1 8 1')
assert.equal(lines[8],'1 1 1')
assert.equal(lines[9],'0 1 2 3 4 5 6 7 70000 0.3 0 2.7e-9')
assert.equal(lines[10],'1 0.5 0')
assert.equal(lines[11],'1 0 0')
assert.equal(lines[33],'0 0 -2')
assert(toNative(null,{...deck,hexI:true}).startsWith('GFEM1I 8 1\n'))

// Joint decks append one seven-value row per node.
const joint=Float64Array.from({length:56},(_,i)=>i)
const linked={...deck,joint,prescribed:new Float64Array(24)}
const rows=toNative(null,linked).trimEnd().split('\n')
assert.equal(rows.length,lines.length+8)
assert.equal(rows[0],'GFEM2 8 1')
assert.equal(rows[34],'0 1 2 3 4 5 6')
assert.equal(rows[41],'49 50 51 52 53 54 55')
assert(toNative(null,{...linked,hexI:true}).startsWith('GFEM2I 8 1\n'))

assert.throws(()=>toNative(null,null),/Resolve support/)
assert.throws(()=>toNative(null,{...deck,blocked:true}),/Resolve support/)
assert.throws(()=>toNative(null,{...linked,joint:joint.subarray(7)}),/Invalid joint/)
assert.throws(()=>toNative(null,{...deck,joint}),/prescribed motion/)

// Solved presets round-trip through the text format.
for(const [i,hexI,format] of [[3,false,'GFEM1'],[2,true,'GFEM1I'],[8,false,'GFEM2'],[11,true,'GFEM2I']]){
 const p={...preset(i),n:4,hexI},r=solve(p)
 const [head,...body]=toNative(p,r).trimEnd().split('\n')
 const {X,H,material}=r.m
 assert.equal(head,`${format} ${X.length} ${H.length}`)
 assert.equal(body.length,X.length+H.length+3*X.length+(r.joint?X.length:0))
 const numbers=body.map(line=>line.split(' ').map(Number))
 assert(numbers.every(row=>row.every(Number.isFinite)))
 // Text drops the sign of zero.
 const same=(a,b)=>assert.deepEqual(a,Array.from(b,v=>v+0))
 X.forEach((x,k)=>same(numbers[k],x))
 H.forEach((h,k)=>same(numbers[X.length+k],[...h,...material[k]]))
 const dofs=numbers.slice(X.length+H.length,X.length+H.length+3*X.length)
 r.f.flat().forEach((v,k)=>same(dofs[k],[r.fix[k],r.prescribed[k],v]))
 if(r.joint)same(numbers.slice(-X.length).flat(),r.joint)
}
const free={...preset(1),bc:'free'}
assert.throws(()=>toNative(free,solve(free)),/Resolve support/)

const p={...preset(1),n:4}
const cli=spawnSync(process.execPath,[require.resolve('../../src/io/case'),'1','4'],{encoding:'utf8'})
assert.equal(cli.status,0,cli.stderr)
assert.equal(cli.stdout,toNative(p,solve(p)))
console.log('Native deck export passed.')

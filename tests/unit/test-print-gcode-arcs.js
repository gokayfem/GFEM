'use strict'
const assert=require('node:assert/strict')
const {read}=require('../../src/print/gcode')
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b)
const start='M82\nG1 X10 Y0 F60\n'
const points=o=>o.layers.flatMap(l=>l.segments.flat())
const range=(o,k)=>[Math.min(...points(o).map(p=>p[k])),Math.max(...points(o).map(p=>p[k]))]

// Half circles from (10,0) to (20,0): clockwise passes above, counterclockwise below.
for(const [cmd,form,sign] of [['G2','I5 J0',1],['G3','I5',-1],['G02','R5',1],['G3','R5',-1]]){
 const o=read(start+cmd+' X20 Y0 '+form+' E10\nG1 X21 E11')
 assert.deepEqual(o.warnings,[])
 near(o.metres,.011)
 near(o.seconds,11+5*Math.PI)
 const [low,high]=range(o,1)
 near(sign>0?high:low,sign*5,.02)
 near(sign>0?low:high,0)
 const segs=o.layers[0].segments
 assert.deepEqual(segs[0][0],[10,0])
 assert.deepEqual(segs.at(-1),[[20,0],[21,0]])
 segs.slice(1).forEach((s,i)=>assert.deepEqual(s[0],segs[i][1]))
}

// Quarter circle by radius, and the complementary major arc.
const minor=read(start+'G2 X20 Y10 R10 E1'),major=read(start+'G2 X20 Y10 R-10 E1')
near(minor.seconds,10+5*Math.PI)
near(major.seconds,10+15*Math.PI)
near(range(minor,0)[0],10)
near(range(major,0)[0],0,.05)
near(range(major,1)[1],20,.05)
near(read(start+'G3 X20 Y10 R10 E1').seconds,10+5*Math.PI)
near(range(read(start+'G3 X20 Y10 R10 E1'),1)[1],10)

// Full circles, relative endpoints, inches and helices.
const full=read(start+'G3 I-5 E1')
near(full.seconds,10+10*Math.PI)
assert.deepEqual(full.layers[0].segments.at(-1)[1],[10,0])
near(read(start+'G91\nG2 X10 I5 E1').seconds,10+5*Math.PI)
const inch=read('G20\nG3 X2 R1 F60 E1')
near(inch.seconds,Math.PI)
near(range(inch,1)[0],-25.4,.1)
const helix=read(start+'G2 X20 Z1 I5 E1')
assert.equal(helix.layers.length,1)
assert.equal(helix.layers[0].z,1)
near(helix.seconds,10+Math.hypot(5*Math.PI,1))
assert.ok(read('G2 I100000 E1 F60').layers[0].segments.length<=128)
assert.throws(()=>read('G2 I100000 E1 F60\n'.repeat(2000)),/segment limit/)

// Unusable arcs still advance position and extrusion.
for(const bad of ['G2 X20 E10','G2 X20 R2 E10','G2 X20 I5 R5 E10','G2 X20 I0.1 E10','G3 P2 X20 I5 E10','G18\nG2 X20 I5 E10']){
 const o=read(start+bad+'\nG1 X21 E11')
 assert.deepEqual(o.layers[0].segments,[[[20,0],[21,0]]],bad)
 near(o.metres,.011)
 assert.match(o.warnings[0],/G[23] arc skipped/)
}

const zero=read('M82\nG1 X10 Y4 E5 F100\nG92\nG1 X10 E5')
assert.deepEqual(zero.layers[0].segments.at(-1),[[10,4],[20,4]])
near(zero.metres,.01)

const routine='M73 P0 R10\nM201 X1000\nM203 X200\nM204 P1250\nM205 X8\nM862.3 P "MK3S"\nM115 U3\nM140 S60\nM104 S215\nM190 S60\nM109 S215\nM107\nM900 K0.05\nM221 S95\nM486 S0\n'
assert.deepEqual(read(routine+start).warnings,[])
const noisy=Array.from({length:30},(_,i)=>'M'+(3000+i)).join('\n')+'\n'+start+'G5 X20 Y0 I1 J1 P1 Q1'
const {warnings}=read(noisy)
assert.equal(warnings.length,16)
assert.match(warnings[0],/G5 skipped/)
assert.equal(warnings.at(-1),'16 more warnings suppressed.')

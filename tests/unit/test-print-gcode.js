'use strict'
const assert=require('node:assert/strict')
const {read}=require('../../src/print/gcode')
assert.equal(globalThis.PrintGCode.read,read)

const preview=read([
 'G21','G90','M82','G0 Z.2 F60','N10 g00x3y4 ; E900',
 'G01 X13 (Y999) E2','G92 E0 X0','G1 X10 E1',
 'G1 E0','G0 Z1','G0 Y6','G0 Z.4','G1 E1','G1 Y7 E2'
].join('\r\n'))
assert.deepEqual(preview.warnings,[])
assert.deepEqual(preview.layers,[
 {z:.2,segments:[[[3,4],[13,4]],[[13,4],[23,4]]],travel:[[[0,0],[3,4]]]},
 {z:.4,segments:[[[23,6],[23,7]]],travel:[[[23,4],[23,6]]]}
])
assert.equal(preview.metres,.004)
assert.ok(Math.abs(preview.seconds-31.6)<1e-9)

const modes=read('G1 F120\nM83\nG1 X2 E2\nG1 X4 E1\nG91\nM82\nG1 X1 E3\nG1 X-1 E4')
assert.deepEqual(modes.layers[0].travel,[[[4,0],[5,0]]])
assert.deepEqual(modes.layers[0].segments.at(-1),[[5,0],[4,0]])
assert.equal(modes.metres,.004)
assert.equal(modes.seconds,3)
const inches=read('G20\nG1 X1 F60\nG21\nG91\nG1 Y1')
assert.deepEqual(inches.layers[0].travel,[[[0,0],[25.4,0]],[[25.4,0],[25.4,1]]])

const bad=read('G2 X7 Y7\nM104 S200\nG1 X9 Ebad\nG1 X5 F0\nG1 X1 E1')
assert.deepEqual(bad.layers[0].segments,[[[7,7],[1,7]]])
assert.equal(bad.seconds,0)
assert.ok(bad.warnings.some(w=>w.includes('G2')))
assert.ok(bad.warnings.some(w=>w.includes('feed rate')))
assert.deepEqual(read('; nothing').layers,[])
assert.throws(()=>read(null),TypeError)
assert.ok(read('G1 X'+'1'.repeat(4100)).warnings.length)
assert.ok(read(Array.from({length:50},(_,i)=>'M'+(100+i)).join('\n')).warnings.length<=16)

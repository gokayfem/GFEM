'use strict'
const assert = require('node:assert/strict')

async function test() {
  const {validCall} = await import('../../tools/agent/tools.mjs')
  const accepts = recipe => validCall('stage_geometry', {recipe})
  const recipe = {kind:'sphere', name:'Ball', radius:2}
  const root = {recipe, parent:null}
  const mirror = {type:'mirror', axis:'X', offset:3}
  const child = {recipe, parent:0, position:[1,2,3], rotation:[0,90,0], scale:[1,2,1],
    material:{color:'#12abCD', metallic:0, roughness:1}, modifiers:[mirror]}
  const scene = {kind:'scene', active:1, objects:[root, child]}
  const patch = (...updates) => ({kind:'patch', updates})
  const curve = {recipe:{kind:'bezier', points:[[0,0,0],[1,1,1]]}}
  assert(accepts(scene))
  assert(accepts({kind:'scene', objects:[curve]}))
  assert(accepts({...scene, active:31, objects:Array(32).fill(root)}))
  assert(accepts(patch({index:0, hidden:false}, {index:1, parent:null, modifiers:[]})))
  assert(accepts(patch({index:31, modifiers:Array(16).fill(mirror)})))

  for (const invalid of [
    {...scene, active:2}, {...scene, objects:[]}, {...scene, objects:Array(33).fill(root)},
    {...scene, objects:[{...root, parent:1}, child]}, {...scene, objects:[{...root, hidden:true}, child]},
    {...scene, objects:[root, curve]}, {...scene, objects:[root, {recipe:scene}]},
    {...scene, objects:[root, {...child, parent:2}]},
    patch(), patch({index:0}), patch({index:32, hidden:true}), patch({index:0, recipe}),
    patch({index:1, hidden:true}, {index:1, hidden:false}),
    patch({index:0, position:[1,2]}), patch({index:0, material:{color:'red'}}),
    patch({index:0, modifiers:Array(17).fill(mirror)}),
    patch({index:0, modifiers:[{type:'subdivision', iterations:5}]})
  ]) assert(!accepts(invalid), JSON.stringify(invalid))
  console.log('Studio OMP validation passed')
}

test().catch(error => {
  console.error(error)
  process.exitCode = 1
})

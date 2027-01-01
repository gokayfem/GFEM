'use strict'
const fs = require('node:fs')
const {extname} = require('node:path')
const {readOBJ,writeOBJ,asShell} = require('../../src/io/surface-io')
const {fluidCSV,fluidVTU} = require('../../src/fluids/sph-export')
const usage = `node tools/cli/spatial-cli.cjs [--native] fluid <dam|collision|drop|scene.json> <additional-seconds> <out.json|out.csv|out.vtu>
node tools/cli/spatial-cli.cjs [--native] surface <torus|saddle|flange|part.obj|mesh.json> <target-length> <tri|mixed|quad> <out.obj|out.json>
Fluid JSON stores a restart. Surface mesh JSON takes vertices and zero-based faces.
Surface JSON output assumes mm and creates an unloaded shell with placeholder properties.
Existing files are never replaced.`

function read(file) {
  const stat = fs.statSync(file)
  if (!stat.isFile() || stat.size > 32*1024*1024) throw Error('Expected a regular input file up to 32 MiB.')
  const source = fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')
  return extname(file).toLowerCase()==='.obj' ? readOBJ(source) : JSON.parse(source)
}

function json(value) {
  return JSON.stringify(value,(_,v)=>{
    if (typeof v==='number' && !Number.isFinite(v)) throw Error('Nonfinite output')
    return v
  })+'\n'
}

function fluid(input,seconds,format,engine) {
  if (!Number.isFinite(seconds) || seconds<0) throw Error('Expected nonnegative seconds.')
  const scene = extname(input).toLowerCase()==='.json' ? read(input) : require('../../src/fluids/sph-scenes')(input)
  const run = require('../../src/fluids/sph')(scene,engine)
  try {
    const end = run.time+seconds
    if (!Number.isFinite(end) || (seconds>0 && end===run.time)) throw Error('Duration outside representable range.')
    if (seconds>100000*scene.dt) throw Error('Duration exceeds 100000 substeps.')
    for (let i=0;run.time<end;i++) {
      const before = run.time
      // Avoid passing roundoff after the final substep to the adaptive integrator.
      if (i && end-before<1e-13) break
      if (i>=100000) throw Error('Exceeded 100000 substeps.')
      run.step(end-before)
      if (!(run.time>before)) throw Error('Fluid time failed to advance.')
    }
    const frame = run.snapshot()
    const data = format==='.json' ? json(run.save()) : format==='.csv' ? fluidCSV(frame) : fluidVTU(frame)
    return {data,summary:`${frame.fluid} particles, ${frame.steps} steps, t=${frame.time} s`}
  } finally { run.close() }
}

function surface(input,length,mode,format,engine) {
  let mesh
  if (['.obj','.json'].includes(extname(input).toLowerCase())) mesh = read(input)
  else {
    const presets = require('../../src/mesh/surface-examples')()
    if (!Object.hasOwn(presets,input)) throw Error('Unknown surface preset or input type.')
    mesh = presets[input]
  }
  const result = require('../../src/mesh/surface')(mesh,{length,mode},engine)
  const shell = format==='.json' ? asShell(result) : null
  return {data:shell ? json(shell) : writeOBJ(result),
    summary:`${result.vertices.length} vertices, ${result.faces.length} faces`+(shell?'\n'+shell.notes:'')}
}

function main(args) {
  if (args.length===1 && args[0]==='--help') return console.log(usage)
  const native = args[0]==='--native'
  if (native) args.shift()
  const [kind,input,value,mode] = args
  const out = args.at(-1)
  const formats = kind==='fluid' && args.length===4 ? ['.json','.csv','.vtu']
    : kind==='surface' && args.length===5 ? ['.obj','.json'] : []
  if (!formats.length || !value.trim()) throw Error(usage)
  const format = extname(out).toLowerCase()
  if (!formats.includes(format)) throw Error(usage)
  if (fs.existsSync(out)) throw Error('Output already exists: '+out)
  const engine = native ? require('../../src/solver/native-elements')() : undefined
  try {
    const {data,summary} = kind==='fluid' ? fluid(input,Number(value),format,engine)
      : surface(input,Number(value),mode,format,engine)
    fs.writeFileSync(out,data,{flag:'wx'})
    console.log(summary)
  } finally { engine?.close() }
}
try { main(process.argv.slice(2)) }
catch (err) { console.error(err.message); process.exitCode = 1 }

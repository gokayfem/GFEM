'use strict'
const {extname} = require('node:path')
const cli = require('./cli-args')
const {readOBJ,writeOBJ,asShell} = require('../../src/io/surface-io')
const {fluidCSV,fluidVTU} = require('../../src/fluids/sph-export')
const usage = `node tools/cli/spatial-cli.cjs [--native] fluid <dam|collision|drop|scene.json> <additional-seconds> <out.json|out.csv|out.vtu>
node tools/cli/spatial-cli.cjs [--native] surface <torus|saddle|flange|part.obj|mesh.json> <target-length> <tri|mixed|quad> <out.obj|out.json>
Fluid JSON stores a restart. Surface mesh JSON takes vertices and zero-based faces.
Surface JSON output assumes mm and creates an unloaded shell with placeholder properties.
Existing files are never replaced.`

function read(file) {
  const source = cli.input(file,undefined,'Expected a regular input file up to 32 MiB.').toString('utf8').replace(/^\uFEFF/,'')
  if (extname(file).toLowerCase()==='.obj') return readOBJ(source)
  const data = JSON.parse(source)
  if (!data || typeof data!=='object' || Array.isArray(data)) throw Error('Expected a JSON object in '+file)
  return data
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
  const warnings = Array.isArray(mesh?.warnings) ? mesh.warnings : []
  const shell = format==='.json' ? asShell({...result,warnings}) : null
  return {data:shell ? json(shell) : writeOBJ(result),
    summary:`${result.vertices.length} vertices, ${result.faces.length} faces`+(shell?'\n'+shell.notes:warnings.map(w=>'\n'+w).join(''))}
}

function main(argv) {
  const {args,native} = cli.parse(argv,usage,{min:4,max:5,native:true})
  const [kind,input,value,mode] = args
  const out = args.at(-1)
  const formats = kind==='fluid' && args.length===4 ? ['.json','.csv','.vtu']
    : kind==='surface' && args.length===5 ? ['.obj','.json'] : []
  if (!formats.length || !value.trim()) throw Error(usage)
  const format = extname(out).toLowerCase()
  if (!formats.includes(format)) throw Error(usage)
  const number = cli.decimal(value)
  if (!Number.isFinite(number)) throw Error('Expected a decimal number: '+value)
  cli.newOutput(out)
  const engine = native ? require('../../src/solver/native-elements')() : undefined
  try {
    const {data,summary} = kind==='fluid' ? fluid(input,number,format,engine)
      : surface(input,number,mode,format,engine)
    cli.writeNew(out,data)
    console.log(summary)
  } finally { engine?.close() }
}
cli.run(usage,main)

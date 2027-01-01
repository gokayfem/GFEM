'use strict'
const fs = require('node:fs')
const {join} = require('node:path')
const {spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')
const dir = fs.mkdtempSync(join(require('node:os').tmpdir(),'gfem-spatial-'))
function run(args,status=0) {
  const flags = process.argv.includes('--native') ? ['--native'] : []
  const p = spawnSync(process.execPath,[join(__dirname,'../../tools/cli/spatial-cli.cjs'),...flags,...args.split(' ')],
    {cwd:dir,encoding:'utf8',timeout:30000})
  assert.equal(p.status,status,p.stderr || String(p.error || args))
  return p.stderr
}
const read = file=>fs.readFileSync(join(dir,file),'utf8')
try {
  run('fluid dam 0.002 restart.json')
  const restart = read('restart.json')
  assert.equal(JSON.parse(restart).time,.002)
  run('fluid restart.json 0.001 frame.csv')
  const rows = read('frame.csv').trim().split('\n')
  assert.equal(rows.length,JSON.parse(restart).fluid+1)
  assert.equal(Number(rows[1].split(',')[1]),.003)
  run('fluid restart.json 0 frame.vtu')
  assert.match(read('frame.vtu'),/UnstructuredGrid/)
  assert.match(run('fluid dam 0 restart.json',1),/already exists/)
  assert.equal(read('restart.json'),restart)
  run('fluid dam -1 bad.csv',1)
  assert(!fs.existsSync(join(dir,'bad.csv')))
  run('surface saddle 7 mixed sheet.obj')
  const mesh = require('../../src/io/surface-io').readOBJ(read('sheet.obj'))
  fs.writeFileSync(join(dir,'mesh.json'),JSON.stringify(mesh))
  for (const ext of ['obj','json']) {
    run(`surface ${ext==='obj'?'sheet.obj':'mesh.json'} 7 tri shell-${ext}.json`)
    const shell = JSON.parse(read('shell-'+ext+'.json'))
    assert(shell.elements.length && shell.elements.every(e=>e.type==='Shell3'))
  }
  console.log('Spatial CLI passed')
} finally { fs.rmSync(dir,{recursive:true,force:true}) }

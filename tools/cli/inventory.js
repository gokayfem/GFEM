// Usage: node tools/cli/inventory.js materials/inventory.csv
'use strict'
const fs=require('node:fs'),path=require('node:path'),C=require('../../src/materials/catalog-core.js')
const cli=require('./cli-args')
const usage='Usage: node tools/cli/inventory.js [inventory.csv]\nWrites the material inventory to standard output or replaces the given file.'
const header=['collection','group','name','properties','source','note','author','license',
 'E_MPa','nu','rho_kg_m3','alpha_ppm_K','k_W_m_K','cp_J_kg_K','yield_MPa','uts_MPa','mu_Pa_s','visc_m2_s','sound_m_s',
 'E1_MPa','E2_MPa','E3_MPa','nu12','nu23','nu13','G12_MPa','G23_MPa','G13_MPa','status','caution']
function row(c){
 const p=c.props
 return [c.origin,c.group,c.name,C.kind(c),c.source,c.note,c.author,c.license,
  p.E,p.nu,p.rho?+(p.rho*1e12).toPrecision(14):null,p.alpha,p.k,p.cp,p.yield,p.uts,p.mu,p.visc,p.sound,
  ...(p.ortho||Array(9)),c.status,c.caution]
}
function escape(v){
 if(v===undefined||v===null)return ''
 if(typeof v==='number')return String(v)
 const s=/^\s*[=+@-]/.test(v)?"'"+v:v
 return '"'+s.replaceAll('"','""')+'"'
}
function main(args){
 const [output]=cli.parse(args,usage,{min:0,max:1}).args
 if(output){
  const parent=path.dirname(output)
  if(!fs.statSync(parent,{throwIfNoEntry:false})?.isDirectory())throw Error('Output directory does not exist: '+parent)
  if(fs.statSync(output,{throwIfNoEntry:false})?.isDirectory())throw Error('Output path is a directory: '+output)
 }
 const records=C.load(n=>fs.readFileSync(path.join(__dirname,'../..',n)))
 const csv='\ufeff'+[header,...records.map(row)].map(r=>r.map(escape).join(',')).join('\r\n')+'\r\n'
 if(output)fs.writeFileSync(output,csv)
 else process.stdout.write(csv)
}
cli.run(usage,main)

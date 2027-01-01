// Usage: node tools/cli/inventory.js materials/inventory.csv
'use strict'
const fs=require('node:fs'),path=require('node:path'),C=require('../../src/materials/catalog-core.js')
const records=C.load(n=>fs.readFileSync(path.join(__dirname,'../..',n)))
const header=['collection','group','name','properties','source','note','author','license',
 'E_MPa','nu','rho_kg_m3','alpha_ppm_K','k_W_m_K','cp_J_kg_K','yield_MPa','uts_MPa','mu_Pa_s','visc_m2_s','sound_m_s',
 'E1_MPa','E2_MPa','E3_MPa','nu12','nu23','nu13','G12_MPa','G23_MPa','G13_MPa']
function row(c){
 const p=c.props
 return [c.origin,c.group,c.name,C.kind(c),c.source,c.note,c.author,c.license,
  p.E,p.nu,p.rho?+(p.rho*1e12).toPrecision(14):null,p.alpha,p.k,p.cp,p.yield,p.uts,p.mu,p.visc,p.sound,
  ...(p.ortho||Array(9))]
}
function escape(v){
 if(v===undefined||v===null)return ''
 if(typeof v==='number')return String(v)
 const s=/^\s*[=+@-]/.test(v)?"'"+v:v
 return '"'+s.replaceAll('"','""')+'"'
}
const csv='\ufeff'+[header,...records.map(row)].map(r=>r.map(escape).join(',')).join('\r\n')+'\r\n'
if(process.argv[2])fs.writeFileSync(process.argv[2],csv)
else process.stdout.write(csv)

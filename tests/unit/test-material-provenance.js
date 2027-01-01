'use strict'
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const root=path.join(__dirname,'../..'),read=n=>fs.readFileSync(path.join(root,n),'utf8')
const C=require('../../src/materials/catalog-core'),cs=C.load(read)
const find=(name,origin)=>{
 const c=cs.find(c=>c.name===name&&c.origin===origin)
 a(c,name+' in '+origin)
 return c
}
const flagged=cs.filter(c=>c.status==='provisional')

// Derived Poisson ratios for metals.
const freecad=cs.filter(c=>c.origin==='FreeCAD')
for(const c of freecad)if(c.source.includes('/Metal/')&&c.note.includes('derived from E and G assuming'))
 a(c.props.nu>=.25&&c.props.nu<=.4,c.name)
for(const name of ['Copper-122a','Copper-220','Copper-230','Copper-443','Copper-464']){
 const c=find(name,'FreeCAD')
 a(!('nu' in c.props)&&c.props.E>0,name)
 a.equal(C.kind(c),'Reference')
 a.match(c.note,/withheld/)
}
a.equal(find('Aluminum 6061-T6','FreeCAD').props.nu,.33)

// Provisional status.
for(const [name,origin] of [['Nichrome (heating circuit)','COMSOL examples'],['Polyethylene (DEM 3)','Abaqus'],
 ['Polyethylene (DEM 6–7)','Abaqus'],['AISI 8620 steel · 1.9 mm case','Engineering grades'],['S235JO','FreeCAD']])
 a.equal(find(name,origin).status,'provisional',name)
const wood=cs.filter(c=>/^(Resonant spruce|Sycamore maple)/.test(c.name))
a.equal(wood.length,8)
a(wood.every(c=>c.status==='provisional'))
for(const c of cs)if(/before reuse|Use only (to|for)|provisional/i.test(c.note||''))a.equal(c.status,'provisional',c.name)
const ni=find('Nichrome (heating circuit)','COMSOL examples')
a(C.searchable(ni).includes('provisional'))
a.throws(()=>C.check({...ni,status:'doubtful'}),/status/)
a.throws(()=>C.check({...ni,caution:undefined}),/caution/)
a.throws(()=>C.check({...ni,status:undefined}),/caution/)

// Attribution on every record and in the bundled notices.
for(const c of cs)a(c.author&&c.license,c.name)
a.throws(()=>C.load(()=>JSON.stringify([{name:'x',group:'g',source:'https://example.org'}])),/author or license/)
const build=read('scripts/build-web.js'),attributions=read('materials/ATTRIBUTIONS.md')
for(const f of ['materials/NOTICES.md','materials/ATTRIBUTIONS.md','materials/ANSYS.md'])a(build.includes("'"+f+"'"),f)
for(const c of cs)if(c.license==='CC BY 4.0')a(attributions.includes(c.source),c.source)
a(attributions.includes('https://creativecommons.org/licenses/by/4.0/'))

// FreeCAD credits and dated adaptation.
const credited=freecad.filter(c=>/credit to/i.test(read('materials/freecad-source/'+decodeURIComponent(c.source.split('/Resources/Materials/')[1]))))
a.equal(credited.length,15)
for(const c of credited)a(c.note.includes("with permission and credit to the 'Copper Development Association' (CDA)"),c.name)
const notices=read('materials/NOTICES.md')
a(notices.includes('2027-01-02')&&notices.includes('docs.software.vt.edu')&&notices.includes('8620'))
for(const id of Object.keys(C.sources))a(notices.includes(id+'.json'),'No reuse basis for '+id)

// Saved metadata, with and without the new fields.
const validate=require('../../src/project/contract'),{types}=require('../../src/mechanics/elements')
const P=require('../../src/project/project'),convert=require('../../src/project/project-units')
const old={name:ni.name,origin:ni.origin,source:ni.source,note:ni.note}
const kept={...old,...C.credits(ni)}
a.deepEqual(Object.keys(C.credits(ni)),['author','license','status','caution'])
a.deepEqual(C.credits({name:'x'}),{})
const model=extra=>{
 const m=require('../../src/models/element-examples')('Hex8')
 const {E,nu,rho}=ni.props
 m.props={E,nu,rho,catalog:{...extra,values:[E,nu,rho]}}
 return m
}
for(const meta of [old,kept]){
 validate(model(meta),types)
 const doc=P.empty()
 P.addModel(doc,model(meta),'structural')
 a.deepEqual(P.parse(JSON.stringify(doc)).parts[0].model.props.catalog,{...meta,values:model(meta).props.catalog.values})
 const run=require('../../src/fluids/sph')({...require('../../src/fluids/sph-scenes')('collision',8),catalog:meta})
 run.close()
 const {preset,solve}=require('../../src/models/model')
 solve({...preset(0),catalog:{...meta,missingExpansion:false}})
}
a.equal(convert(model(kept),'toSI').props.catalog.license,ni.license)
a.throws(()=>validate(model({...kept,license:4}),types),/catalog\.license/)
a.throws(()=>validate(model({...kept,author:'x'.repeat(5000)}),types),/catalog\.author/)
P.parse(read('examples/bracket.gfem.json'))

// The Static Structural target copies attribution.
const ctx={Cards:C,p:{},update:f=>f()}
vm.runInNewContext(read('web/ui/catalog-targets.js'),ctx)
ctx.catalogTargets.lab.apply(ni)
a.equal(ctx.p.catalog.author,ni.author)
a.equal(ctx.p.catalog.license,ni.license)

// The inventory report matches the records.
const csv=execFileSync(process.execPath,[path.join(root,'tools/cli/inventory.js')],{encoding:'utf8',maxBuffer:1<<26})
a(csv===read('materials/inventory.csv'),'Regenerate with node tools/cli/inventory.js materials/inventory.csv')

// Notices index.
const index=read('notices/README.md')
for(const f of fs.readdirSync(path.join(root,'notices')))if(f!=='README.md')a(index.includes(']('+f+')'),f+' is not indexed')
for(const [,url] of index.matchAll(/\]\(([^\s)]+)\)/g))
 if(!/^https?:/.test(url))a(fs.existsSync(path.join(root,'notices',url)),url)
for(const [,f] of build.matchAll(/'((?:notices|materials)\/[^']+)'/g))a(fs.existsSync(path.join(root,f)),f)
for(const c of cs)a(!/(^|[^L])GPL/i.test(c.license),c.name)
a(index.includes('GPL-2.0-only.txt')&&notices.includes('GPL-2.0-only.txt'))
console.log('Passed provenance checks for',cs.length,'records, including',flagged.length,'provisional.')

// Elements JSON preflight. Geometry and assembly checks stay in elements.js.
;(()=>{
'use strict'
const fields={
 model:['name','notes','type','mode','solver','contact','obstacles','equations','steps','transient','modal','gravity','inertia','nodes','elements','groups','materials','props','supports','loads'],
 element:['type','nodes','props','material','mode'],
 props:['E','nu','eigen','bbar','thickness','area','width','height','ref','shear','drill','k','kt','kr','dir','rho','plastic','orthotropic','hyperelastic','viscosity','interface','section','layers','mixed','catalog'],
 catalog:['name','origin','source','values','note','author','license','status','caution'],
 support:['nodes','group','values','basis'],
 load:['nodes','group','kind','vector','value','linear','moment','point']
}
function check(ok,path,message){
 if(!ok)throw Error(path+' '+message)
}
function object(value,path,schema){
 check(value&&typeof value==='object'&&!Array.isArray(value),path,'must be an object.')
 if(schema)for(const key of Object.keys(value))
  check(fields[schema].includes(key),path+'.'+key,'is unsupported by Elements.')
}
function array(a,path,min,max,valid){
 check(Array.isArray(a)&&a.length>=min&&a.length<=max,path,'must be an array of length '+(min===max?min:min+'–'+max)+'.')
 if(valid)for(let i=0;i<a.length;i++)if(!valid(a[i]))throw Error(path+'['+i+'] is invalid.')
}
function properties(p,path){
 object(p,path,'props')
 for(const [key,v] of Object.entries(p)){
  const at=path+'.'+key
  if(key==='catalog'){
   object(v,at,'catalog')
   for(const s of ['name','origin','source'])check(typeof v[s]==='string'&&v[s].length<=4096,at+'.'+s,'must be text up to 4096 characters.')
   for(const s of ['note','author','license','status','caution'])if(s in v)check(typeof v[s]==='string'&&v[s].length<=4096,at+'.'+s,'must be text up to 4096 characters.')
   check(v.name.trim(),at+'.name','must identify the material.')
   const n=p.orthotropic?19:3
   array(v.values,at+'.values',n,n,Number.isFinite)
   check(matchesCatalog(p),at,'no longer matches the material. Remove catalog after editing its properties.')
  }
  else if(key==='layers')array(v,at,1,128)
  else if(key==='kt'||key==='kr')array(v,at,3,3,x=>Number.isFinite(x)&&x>0)
  else if(key==='mixed')check(v===true,at,'must be true for mixed Hex27.')
  else if(['section','interface'].includes(key))object(v,at)
  else if(key==='plastic'){
   object(v,at)
   check(Object.keys(v).every(k=>['yield','H','C'].includes(k))&&Number.isFinite(v.yield)&&v.yield>0&&Number.isFinite(v.H)&&v.H>=0,at,'requires yield > 0 and H ≥ 0.')
   if('C' in v)check(Number.isFinite(v.C)&&v.C>=0,at+'.C','requires a nonnegative kinematic hardening modulus.')
  }
  else if(key==='orthotropic')array(v,at,18,18,Number.isFinite)
  else if(key==='hyperelastic')check(v===true,at,'must be true to use compressible neo-Hookean elasticity.')
  else if(key==='bbar')check(typeof v==='boolean',at,'must be true or false.')
  else if(key==='ref'||key==='dir'){
   array(v,at,3,3,Number.isFinite)
   check(v.some(x=>x!==0),at,'must be nonzero.')
  }else{
   check(Number.isFinite(v),at,'must be a finite number.')
   if(key==='rho')check(v>=0,at,'must be nonnegative.')
   else if(key==='nu')check(v>-1&&v<.5,at,'must be between -1 and 0.5 (exclusive).')
   else if(key!=='eigen')check(v>0,at,'must be positive.')
  }
 }
}
// Defaults may span several families in a mixed mesh. A local override
// targets just one cell, so reject properties its kernel would ignore.
function localProperties(e,t,mode,path){
 const name=e.type,active=activeProperties(e,t,mode)
 for(const key of Object.keys(e.props))
  check(active[key]!==false,path+'.'+key,'is inactive for '+name+(t.dim===2?' in '+mode+' mode':'')+'.')
}
function activeProperties(e,t,mode){
 const name=e.type,spring=name==='Ground1'||name==='Spring2'
 const shell=name==='Shell3'||name==='Shell4',beam=name==='Beam2'||name==='BeamT2'
 const truss=name==='Truss2'||name==='Truss3'
 const bushing=name==='Bushing2',material=!spring&&!bushing
 return {
  area:truss,width:beam||name==='Frame2',height:beam||name==='Frame2',ref:beam||bushing,
  thickness:shell||name.startsWith('Mem')||t.dim===2&&mode!=='axisym',
  shear:name==='BeamT2'||name==='Shell4',drill:shell,k:spring,dir:spring||bushing,
  kt:bushing,kr:bushing,E:material,nu:material&&!truss&&name!=='Frame2',eigen:material,rho:material
 }
}
// Inherited section and connector defaults that no inheriting element uses.
// Shared material constants stay exempt, as does thickness on continuum
// cells, which the Gmsh reader and planar mode switches leave behind.
// Values equal to the kernel default express no different intent.
function unusedDefaults(m,cells){
 const exempt=new Set(['E','nu','rho'])
 const neutral={eigen:0,thickness:1,area:100,width:10,height:10,shear:5/6,drill:1e-3,k:1000,
  kt:[1000,1000,1000],kr:[100000,100000,100000],dir:[1,0,0]}
 const sources=new Map(),tables=new Map()
 function source(p,path){
  if(!sources.has(p))sources.set(p,{path,p,used:new Set(),types:new Set()})
  return sources.get(p)
 }
 for(const {e,t,mode} of cells){
  const material=e.material===undefined?undefined:m.materials?.[e.material]
  const id=e.type+'/'+mode
  if(!tables.has(id))tables.set(id,activeProperties(e,t,mode===3?'axisym':'stress'))
  const active=tables.get(id)
  const visit=(p,path)=>{
   if(!p)return
   const s=source(p,path)
   s.types.add(e.type)
   for(const key in p)if(active[key]||key==='thickness'&&t.dim)s.used.add(key)
  }
  visit(m.props,'model.props')
  visit(material,'model.materials.'+e.material)
 }
 const unused=[]
 for(const {path,p,used,types} of sources.values())for(const [key,v] of Object.entries(p)){
  if(exempt.has(key)||used.has(key)||!Object.hasOwn(neutral,key)&&key!=='ref')continue
  if(JSON.stringify(v)===JSON.stringify(neutral[key]))continue
  unused.push({path:path+'.'+key,key,types:[...types]})
 }
 return unused
}
function validateElementModel(m,types){
 object(m,'model','model')
 for(const field of ['type','name','notes'])if(field in m)check(typeof m[field]==='string','model.'+field,'must be text.')
 if('obstacles' in m)array(m.obstacles,'obstacles',1,100)
 if('contact' in m){
  const a=m.contact
  object(a,'contact')
  check(m.obstacles?.length&&m.steps&&!m.transient,'contact','requires obstacles and quasistatic steps.')
  check(a.method==='hard','contact.method','must be hard. Omit contact for penalty enforcement.')
  for(const k of Object.keys(a))check(['method','tolerance','maxSweeps','friction'].includes(k),'contact.'+k,'is unsupported.')
  if('friction' in a)check(Number.isFinite(a.friction)&&a.friction>=0&&a.friction<=2,'contact.friction','must be between 0 and 2.')
  if('tolerance' in a)check(Number.isFinite(a.tolerance)&&a.tolerance>0,'contact.tolerance','requires a positive gap tolerance in mm.')
  if('maxSweeps' in a)check(Number.isInteger(a.maxSweeps)&&a.maxSweeps>=1&&a.maxSweeps<=1000000,'contact.maxSweeps','must be 1 to 1000000.')
 }
 if('gravity' in m)array(m.gravity,'gravity',3,3,Number.isFinite)
 if('equations' in m)array(m.equations,'equations',0,50000)
 if('steps' in m){
  object(m.steps,'steps')
  check(!m.transient,'steps','cannot be combined with transient.')
 }
 if('transient' in m)object(m.transient,'transient')
 if('modal' in m){
  object(m.modal,'modal')
  const k=m.modal.count
  check(Object.keys(m.modal).length===1&&Number.isInteger(k)&&k>=1&&k<=32,'modal','requires only count, an integer from 1 to 32.')
  check(!m.steps&&!m.transient&&!m.gravity&&!m.loads?.length&&!m.obstacles&&(!m.solver||m.solver==='auto'),
   'modal','requires an unloaded model without steps, transient, gravity or obstacles, and the auto solver.')
 }
 if('solver' in m)check(['auto','band','sparse','multiplier','pcg','pcg-mg','pcg-schwarz'].includes(m.solver),'model.solver','must be auto, band, sparse, pcg, pcg-mg, pcg-schwarz or multiplier.')
 if(['pcg','pcg-mg','pcg-schwarz'].includes(m.solver))check(!m.transient&&!m.steps&&!m.obstacles&&!m.equations?.length,'PCG','requires linear statics without equations or contact.')
 if('mode' in m)check(['solid','stress','strain','axisym'].includes(m.mode),'model.mode','is an unknown plane model.')
 if('props' in m)properties(m.props,'model.props')
 if('materials' in m){
  object(m.materials,'model.materials')
  for(const [name,p] of Object.entries(m.materials))properties(p,'model.materials.'+name)
 }
 array(m.nodes,'model.nodes',1,12000)
 for(const [i,x] of m.nodes.entries())array(x,'nodes['+i+']',3,3,Number.isFinite)
 const node=i=>Number.isInteger(i)&&i>=0&&i<m.nodes.length
 if('inertia' in m){
  check(m.transient||m.gravity||m.modal,'inertia','requires transient, gravity or modal analysis.')
  array(m.inertia,'inertia',1,12000)
  for(const a of m.inertia){
   object(a,'inertia')
   check(Object.keys(a).every(k=>['mass','rotary','node'].includes(k))&&node(a.node)&&
   ('mass' in a||'rotary' in a),'inertia','requires a node and mass or rotary inertia.')
   if('mass' in a)check(Number.isFinite(a.mass)&&a.mass>=0,'inertia.mass','must be nonnegative.')
   if('rotary' in a)array(a.rotary,'inertia.rotary',3,3,x=>Number.isFinite(x)&&x>=0)
  }
 }
 array(m.elements,'model.elements',1,10000)
 const meanDefaults=new Map()
 const activeDofs=new Uint8Array(m.nodes.length)
 for(const [i,e] of m.elements.entries()){
  const at='elements['+i+']'
  object(e,at,'element')
  check(typeof e.type==='string'&&Object.hasOwn(types,e.type),at+'.type','is unknown: '+e.type)
  const t=types[e.type],size=t.make?t.nodes:t.nodes.length
  array(e.nodes,at+'.nodes',size,size,node)
  const mask=t.dofs?t.dofs.reduce((bits,d)=>bits|(1<<d),0):(1<<t.dim)-1
  for(const id of e.nodes)activeDofs[id]|=mask
  if('mode' in e)check(t.dim===2&&['stress','strain','axisym'].includes(e.mode),at+'.mode','requires a planar element and stress, strain or axisym.')
  if('material' in e)check(typeof e.material==='string'&&Object.hasOwn(m.materials||{},e.material),at+'.material','must name a defined material.')
  const mode=e.mode||m.mode||'stress'
  if('props' in e){
   properties(e.props,at+'.props')
   localProperties(e,t,mode,at+'.props')
  }
  const material=e.material===undefined?undefined:m.materials[e.material]
  const compatible=e.type==='Hex8'||e.type==='Quad4'&&(mode==='strain'||mode==='axisym')
  if(e.props?.bbar)check(compatible,at+'.props.bbar','requires Hex8 or a plane-strain or axisymmetric Quad4.')
  // Count only effective defaults. A local false explicitly opts out.
  if(e.props?.bbar===undefined&&(material?.bbar??m.props?.bbar)){
   const path=material?.bbar?'model.materials.'+e.material+'.bbar':'model.props.bbar'
   meanDefaults.set(path,compatible||meanDefaults.get(path)===true)
  }
 }
 for(const [path,used] of meanDefaults)
  check(used,path,'requires at least one Hex8 or plane-strain or axisymmetric Quad4 using this default.')
 if(m.mode==='solid')check(!m.elements.some(e=>types[e.type].dim===2),'model.mode','cannot be solid for planar elements.')
 if('groups' in m){
  object(m.groups,'model.groups')
  for(const [name,group] of Object.entries(m.groups)){
   const path='groups.'+name
   array(group,path,0,Number.MAX_SAFE_INTEGER)
   for(const [j,part] of group.entries())array(part,path+'['+j+']',1,Number.MAX_SAFE_INTEGER,node)
  }
 }
 for(const key of ['supports','loads']){
  if(!(key in m))continue
  array(m[key],key,0,Number.MAX_SAFE_INTEGER)
  for(const [i,q] of m[key].entries()){
   const at=key+'['+i+']'
   object(q,at,key==='loads'?'load':'support')
   check(('nodes' in q)!==('group' in q),at,'requires either nodes or a group.')
   if('nodes' in q)array(q.nodes,at+'.nodes',1,Number.MAX_SAFE_INTEGER,node)
   else check(typeof q.group==='string'&&Object.hasOwn(m.groups||{},q.group)&&m.groups[q.group].length,at+'.group','must name a nonempty group.')
   if(key==='supports'){
    if('basis' in q){
     array(q.basis,at+'.basis',3,3)
     for(const [j,row] of q.basis.entries())array(row,at+'.basis['+j+']',3,3,Number.isFinite)
    }
    array(q.values,at+'.values',1,6,x=>x===null||Number.isFinite(x))
    const prescribed=q.values.reduce((mask,v,d)=>v===null?mask:mask|(1<<d),0)
    check(prescribed,at+'.values','must prescribe at least one component. Remove this support to free all components.')
    if(!q.basis){
     // Keep zero padding for planar and mixed groups, but a support that
     // touches no active component would disappear from assembly entirely.
     const hit=id=>!!(activeDofs[id]&prescribed)
     check(q.nodes?q.nodes.some(hit):m.groups[q.group].some(part=>part.some(hit)),
      at+'.values','targets only inactive components on the selected nodes.')
    }
    continue
   }
   check(['nodal','pressure','traction','force','remote'].includes(q.kind),at+'.kind','is an unknown load type.')
   if(q.kind!=='nodal')check('group' in q,at,'requires a boundary group for a distributed load.')
   // The 0.4 editor may retain a zero placeholder after changing load kinds.
   if(q.kind==='pressure'){
    check(Number.isFinite(q.value),at+'.value','must be a finite pressure.')
    if('vector' in q)array(q.vector,at+'.vector',3,3,x=>x===0)
   }else{
    array(q.vector,at+'.vector',1,q.kind==='nodal'?6:3,Number.isFinite)
    if('value' in q)check(q.value===0,at+'.value','is only supported for pressure.')
   }
   for(const k of ['moment','point'])if(k in q){
    check(q.kind==='remote',at+'.'+k,'requires a remote load.')
    array(q[k],at+'.'+k,3,3,Number.isFinite)
   }
   if('linear' in q){
    check(['pressure','traction'].includes(q.kind),at+'.linear','requires pressure or traction.')
    array(q.linear,at+'.linear',4,4,Number.isFinite)
   }
  }
 }
}
function matchesCatalog(p){
 const v=p.catalog?.values
 if(!Array.isArray(v)||p.plastic||p.hyperelastic||p.layers||p.interface||p.viscosity)return false
 if(p.orthotropic&&(!Array.isArray(p.orthotropic)||'E' in p||'nu' in p))return false
 const actual=p.orthotropic?[...p.orthotropic,p.rho]:[p.E,p.nu,p.rho]
 return actual.length===v.length&&actual.every((x,i)=>x===v[i])
}
validateElementModel.matchesCatalog=matchesCatalog
validateElementModel.unusedDefaults=unusedDefaults
// Shared by inspection and the time/step solvers. Keep this out of topology:
// an editor draft can temporarily have mismatched load and support histories.
validateElementModel.history=function(m){
 const limit=10001
 if('transient' in m){
  const p=m.transient
  check(p&&typeof p==='object'&&!Array.isArray(p),'Transient:','expected a settings object.')
  for(const key of Object.keys(p))check(['dt','factors','loadFactors','supportFactors','supportRate','alpha','beta','velocity','displacement'].includes(key),'Transient:','unsupported field '+key)
  const {dt,factors,alpha=0,beta=0,supportFactors:s}=p
  check(Number.isFinite(dt)&&dt>0&&(dt/2)**2>0&&Number.isFinite((dt/2)**2),'Transient:','dt must be positive and finite.')
  check([alpha,beta].every(x=>Number.isFinite(x)&&x>=0),'Transient:','damping coefficients must be finite and nonnegative.')
  check(Array.isArray(factors)&&factors.length>=2&&factors.length<=limit,'Transient:','expected 2 to '+limit+' load factors.')
  check(s===undefined||Array.isArray(s)&&s.length===factors.length,'Transient:','supportFactors must match factors in length.')
  if('supportRate' in p)check(s!==undefined&&Number.isFinite(p.supportRate),'Transient:','supportRate must be a finite rate per second and requires supportFactors.')
  for(let j=0;j<factors.length;j++)
   check(Number.isFinite(factors[j])&&(s===undefined||Number.isFinite(s[j]))&&Number.isFinite(dt*j),'Transient:','non-finite history at frame '+j)
 }else if('steps' in m){
  const p=m.steps
  object(p,'Nonlinear steps: steps')
  const {factors,supportFactors=factors,maxIterations=30,maxCuts=8}=p
  const valid=a=>Array.isArray(a)&&a.length>=1&&a.length<=limit&&Array.from(a).every(Number.isFinite)
  const keys=['factors','supportFactors','loadFactors']
  if(m.contact){
   for(const k of Object.keys(p))check(keys.includes(k),'Hard contact.','steps.'+k+' is unsupported with linear hard contact.')
   check(valid(factors)&&valid(supportFactors)&&supportFactors.length===factors.length,'Hard contact.','Supply finite load and support factors of equal length.')
   return
  }
  keys.push('maxIterations','maxCuts','restart')
  for(const k of Object.keys(p))check(keys.includes(k),'Nonlinear steps:','unsupported steps field '+k)
  check(valid(factors),'Nonlinear steps:','expected 1 to '+limit+' finite factors.')
  check(valid(supportFactors)&&supportFactors.length===factors.length,'Nonlinear steps:','supportFactors must match factors and be finite.')
  check(Number.isInteger(maxIterations)&&maxIterations>0&&maxIterations<=100,'Nonlinear steps:','maxIterations must be 1 to 100.')
  check(Number.isInteger(maxCuts)&&maxCuts>=0&&maxCuts<=16,'Nonlinear steps:','maxCuts must be 0 to 16.')
 }
}
if(typeof module!=='undefined')module.exports=validateElementModel
else globalThis.validateElementModel=validateElementModel
})()

'use strict'
;(()=>{
const sources={freecad:'FreeCAD',grades:'Engineering grades',alloys:'Articles · alloys',nonmetals:'Articles · nonmetals',
 specialty:'Articles · polymers & electronics',directional:'Articles · directional',design:'EN design values',examples:'COMSOL examples',
 ansys:'Ansys',abaqus:'Abaqus',fea:'Abaqus · articles',comsol:'COMSOL index',fluids:'CoolProp',
 crystals:'DFT · de Jong',laws:'Behavior index'}
const fields={
 E:['Young’s modulus','MPa'],nu:['Poisson ratio',''],rho:['Density','kg/m³',1e12],
 alpha:['Linear expansion','µm/(m·K)'],k:['Conductivity','W/(m·K)'],cp:['Specific heat','J/(kg·K)'],
 yield:['Yield strength','MPa'],uts:['Tensile strength','MPa'],mu:['Dynamic viscosity','Pa·s'],
 visc:['Kinematic viscosity','m²/s'],sound:['Sound speed','m/s']
}
const axes=['E₁','E₂','E₃','ν₁₂','ν₂₃','ν₁₃','G₁₂','G₂₃','G₁₃']
function kind(c){
 const p=c.props||{}
 if(c.origin===sources.laws)return 'Behavior'
 if(!p.rho)return 'Reference'
 if(p.ortho)return 'Orthotropic'
 if(p.E&&Number.isFinite(p.nu))
  return p.k&&p.cp&&Number.isFinite(p.alpha)?'Thermoelastic':'Elastic'
 return c.phase==='liquid'&&p.visc>0?'Liquid':'Reference'
}
function check(c){
 if(!c||typeof c!=='object')throw Error('Expected material record.')
 for(const key of ['name','source','group','origin','note','author','license','phase','status','caution']){
  const s=c[key]
  if(s===undefined&&!['name','source','group','origin'].includes(key))continue
  if(typeof s!=='string'||!s.trim()||s.length>4000)throw Error('Invalid '+key+' in material record.')
 }
 if(c.status!==undefined&&c.status!=='provisional')throw Error('Invalid status in material record.')
 if((c.status===undefined)!==(c.caution===undefined))throw Error('A provisional material record needs both status and caution.')
 const p=c.props
 if(!p||Array.isArray(p)||typeof p!=='object')throw Error('Invalid properties.')
 for(const [key,v] of Object.entries(p)){
  if(key==='ortho'){
   if('E' in p||'nu' in p||!Array.isArray(v)||v.length!==9||!v.every(Number.isFinite))throw Error('Invalid orthotropic data.')
   const [a,b,d,r,s,t]=v
   const x=r*Math.sqrt(b/a),y=s*Math.sqrt(d/b),z=t*Math.sqrt(d/a)
   if(!(Math.min(a,b,d,...v.slice(6))>0&&x*x<1&&1-x*x-y*y-z*z-2*x*y*z>0))throw Error('Unstable orthotropic compliance.')
   continue
  }
  if(!Object.hasOwn(fields,key)||!Number.isFinite(v)||Math.abs(v)>1e14||
    (key==='nu'?v<=-1||v>=.5:key!=='alpha'&&v<=0))throw Error('Invalid '+key+' for '+c.name+'.')
 }
 if(c.phase&&('ortho' in p||'E' in p))throw Error('Conflicting solid and fluid properties.')
 return c
}
function load(read){
 return Object.entries(sources).flatMap(([id,origin])=>JSON.parse(read('materials/'+id+'.json')).map(c=>{
  if(!c?.author||!c.license)throw Error('Missing author or license in '+id+': '+c?.name)
  return check({props:{},...c,origin})
 }))
}
// Optional attribution and review fields kept with an applied material.
function credits(c){
 const out={}
 for(const key of ['author','license','status','caution'])if(c[key])out[key]=c[key]
 return out
}
function compact(s){return s.normalize('NFKD').toLowerCase().replace(/aluminium/g,'aluminum').replace(/[^a-z0-9]/g,'')}
function searchable(c){
 const tags=[c.name,c.group,c.origin,...(c.note||'').split(/\s+/),...(c.status?[c.status]:[])]
 return tags.map(compact).join(' ')
}
const api={load,kind,check,credits,fields,axes,sources,compact,searchable}
if(typeof module!=='undefined')module.exports=api
else globalThis.Cards=api
})()

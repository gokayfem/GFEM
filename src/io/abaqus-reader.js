// Local, constant-property subset of Abaqus input syntax. No file resolution or expression evaluation.
;(()=>{
'use strict'
const fields=new Map([
 ['ELASTIC',['E','nu']],['DENSITY',['rho']],['EXPANSION',['alpha']],
 ['CONDUCTIVITY',['k']],['SPECIFIC HEAT',['cp']]
])
// Only unambiguous nonmaterial keywords may close a material. An unknown law must fail
// even if a complete elastic pair and density have already been read.
const boundaries=new Set([
 'STEP','PART','END PART','ASSEMBLY','END ASSEMBLY','INSTANCE','END INSTANCE',
 'NODE','ELEMENT','NSET','ELSET','ORIENTATION','TRANSFORM','SURFACE','SURFACE INTERACTION',
 'SOLID SECTION','SHELL SECTION','BEAM SECTION','BEAM GENERAL SECTION','MEMBRANE SECTION',
 'TRUSS SECTION','COHESIVE SECTION','CONNECTOR SECTION','CONNECTOR BEHAVIOR','MASS',
 'INITIAL CONDITIONS','BOUNDARY','AMPLITUDE','TIE','CONTACT','CONTACT PAIR','COUPLING',
 'EQUATION','MPC','RIGID BODY','PHYSICAL CONSTANTS','PREPRINT','HEADING'
])
function readAbaqusCards(text,units,filename){
 if(units!=='si'&&units!=='mm')throw Error('Choose Abaqus units si (m, kg, s) or mm (mm, tonne, s).')
 if(typeof text!=='string'||!text.trim()||text.includes('\0'))throw Error('Expected a text Abaqus input file.')
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
 const cards=[],names=new Set()
 let card,pending,line=0
 function fail(reason){throw Error('Abaqus line '+line+(card?' ('+card.name+')':'')+': '+reason)}
 function number(s){
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?$/.test(s))fail('Expected a literal number, got "'+s.slice(0,48)+'".')
  const n=Number(s.replace(/[dD]/,'e'))
  if(!Number.isFinite(n))fail('Number out of range.')
  return n
 }
 function finish(){
  if(!card)return
  if(card.props.E===undefined||card.props.rho===undefined)fail('Each material requires *ELASTIC and *DENSITY.')
  cards.push(card);card=null
 }
 function data(s){
  const values=s.split(',').map(v=>v.trim())
  while(values.length&&!values.at(-1))values.pop()
  const keys=fields.get(pending)
  if(values.length!==keys.length)fail('*'+pending+' needs '+keys.length+' constant value(s). Temperature and field dependence are unsupported.')
  for(const [i,key] of keys.entries()){
   let v=number(values[i])
   // N·mm = mJ. mJ/(mm·s·K) = W/(m·K), while mJ/(tonne·K) = 1e-6 J/(kg·K).
   if(units==='si'&&key==='E')v/=1e6
   if(units==='si'&&key==='rho')v/=1e12
   if(units==='mm'&&key==='cp')v/=1e6
   if(key==='alpha')v*=1e6
   if(!Number.isFinite(v))fail(key+' is out of range after unit conversion.')
   if(key==='nu'?(v<=-1||v>=.5):key!=='alpha'&&v<=0)
    fail(key==='nu'?'Poisson ratio must be between -1 and 0.5, exclusive.':key+' must be positive.')
   card.props[key]=v
  }
  pending=null
 }
 for(let i=0;i<lines.length;i++){
  line=i+1
  let s=lines[i].trim()
  if(!s||s.startsWith('**'))continue
  if(!s.startsWith('*')){
   if(pending)data(s)
   else if(card)fail('Unexpected data or multiple rows. Temperature-dependent tables are unsupported.')
   continue
  }
  if(pending)fail('Missing data for *'+pending+'.')
  while(s.endsWith(',')){
   let next
   do{next=lines[++i]?.trim()}while(next===''||next?.startsWith('**'))
   if(!next||next.startsWith('*'))fail('Incomplete keyword continuation.')
   s+=next
  }
  const normalize=v=>v.trim().replace(/\s+/g,' ').toUpperCase()
  const key=normalize(s.slice(1).split(',',1)[0])
  if(['INCLUDE','PARAMETER','PARAMETER DEPENDENCE','PARAMETER SHAPE VARIATION'].includes(key))
   fail('*'+key+' is unsupported. Supply literal, self-contained material definitions.')
  if(key==='MATERIAL'){
   finish()
   const match=/^\*\s*material\s*,\s*name\s*=\s*(?:"([^"]+)"|([^",]+))$/i.exec(s)
   const name=(match?.[1]??match?.[2]??'').trim()
   if(!name||name.length>80||/[<>\x00-\x1f]/.test(name))fail('Expected *MATERIAL, NAME=label only (1–80 characters).')
   if(names.has(name.toUpperCase()))fail('Duplicate material name '+name+'.')
   names.add(name.toUpperCase())
   card={origin:'Personal',name,group:'Imported',source:filename,props:{},
    note:'Abaqus '+(units==='si'?'m–kg–s':'mm–tonne–s')+' input. Constant isotropic elasticity and density, plus any supplied thermal constants. No strengths, nonlinear behavior or model assignments imported.'}
   continue
  }
  if(boundaries.has(key)){finish();continue}
  if(!fields.has(key)){
   if(card)fail('Unsupported material keyword *'+key+'. Only constant isotropic properties can be imported.')
   continue
  }
  if(!card)fail('*'+key+' requires a preceding *MATERIAL.')
  if(fields.get(key)[0] in card.props)fail('Repeated *'+key+' definition.')
  const seen=new Set()
  for(const option of s.split(',').slice(1)){
   const [k,v,...extra]=option.split('=').map(normalize)
   if(!v||extra.length||seen.has(k))fail('Invalid or duplicate option on *'+key+'.')
   seen.add(k)
   if(k==='DEPENDENCIES'&&v==='0')continue
   if(k==='TYPE'&&['ELASTIC','EXPANSION','CONDUCTIVITY'].includes(key)&&['ISO','ISOTROPIC'].includes(v))continue
   if(k==='ZERO'&&key==='EXPANSION'){number(v);continue} // No temperature dependence.
   fail('Unsupported *'+key+' option '+option.trim()+'. Only constant isotropic properties are supported.')
  }
  pending=key
 }
 if(pending)fail('Missing data for *'+pending+'.')
 finish()
 if(!cards.length)throw Error('No *MATERIAL definitions found in the Abaqus input.')
 return cards
}
if(typeof module!=='undefined')module.exports=readAbaqusCards
else globalThis.readAbaqusCards=readAbaqusCards
})()

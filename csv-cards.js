// One constant isotropic material per CSV record. Column names carry the units.
;(()=>{
'use strict'
const columns={E_MPa:'E',nu:'nu',rho_kg_m3:'rho',alpha_ppm_K:'alpha',k_W_m_K:'k',cp_J_kg_K:'cp'}
const required=['name','source','E_MPa','nu','rho_kg_m3']
const allowed=new Set([...required,...Object.keys(columns),'note'])

function readCSVcards(text,filename){
 if(typeof text!=='string'||!text.trim()||text.includes('\0'))throw Error('Expected a text CSV file.')
 const cards=[],names=new Set()
 let header,line=1,first=1
 function fail(reason){throw Error('CSV line '+first+': '+reason)}
 function record(cells){
  if(!header){
   header=cells
   if(new Set(header).size!==header.length)fail('Duplicate column name.')
   for(const key of header)if(!allowed.has(key))fail('Unknown column or unit "'+key.slice(0,64)+'".')
   for(const key of required)if(!header.includes(key))fail('Missing column '+key+'.')
   return
  }
  if(cells.length!==header.length)fail('Expected '+header.length+' columns, got '+cells.length+'.')
  const row=Object.fromEntries(header.map((key,i)=>[key,cells[i]]))
  for(const key of required)if(!row[key])fail('Missing value for '+key+'.')
  const {name,source}=row
  if(names.has(name.toUpperCase()))fail('Duplicate material name '+name+'.')
  names.add(name.toUpperCase())
  const props={}
  for(const [key,prop] of Object.entries(columns)){
   const s=row[key]
   if(!s)continue
   if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(s))fail('Expected a number in '+key+'.')
   const v=Number(s)/(prop==='rho'?1e12:1)
   if(!Number.isFinite(v)||Math.abs(v)>1e14||v===0&&/[1-9]/.test(s.split(/[Ee]/)[0]))fail(key+' is out of range.')
   if(prop==='nu'?(v<=-1||v>=.5):prop!=='alpha'&&v<=0)fail('Invalid '+key+'.')
   props[prop]=v
  }
  cards.push({origin:'Personal',group:'Imported',name,source,props,note:row.note||'CSV import from '+(filename||'local file')+'.'})
 }
 // Quoted cells may span lines. A closing quote must end the field.
 const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 let cells=[],value='',quoted=false,closed=false
 for(let i=0;i<=input.length;i++){
  const c=input[i]
  if(quoted){
   if(c===undefined)fail('Unclosed quote.')
   if(c==='"'){
    if(input[i+1]==='"'){value+='"';i++}
    else{quoted=false;closed=true}
   }else{
    if(c==='\n')line++
    value+=c
   }
  }else if(c===','||c==='\n'||c===undefined){
   if(c===','||cells.length||closed||value.trim())cells.push(value.trim())
   if(cells.length>allowed.size)fail('Too many columns.')
   if(c!==','){
    if(cells.length)record(cells)
    cells=[]
    first=++line
   }
   value='';closed=false
  }else if(closed)fail('Unexpected text after closing quote.')
  else if(c==='"'){
   if(value)fail('Unexpected quote in unquoted field.')
   quoted=true
  }else value+=c
  if(value.length>4000)fail('Field exceeds 4,000 characters.')
 }
 if(!cards.length)throw Error('No materials found in CSV.')
 return cards
}
globalThis.readCSVcards=readCSVcards
if(typeof module!=='undefined')module.exports=readCSVcards
})()

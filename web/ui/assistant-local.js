// Deterministic shortcuts remain useful without a provider or a local companion.
;(()=>{
'use strict'
function run(text,context,call){
 const [cmd,...parts]=text.trim().split(/\s+/),p=context.project
 function ask(name,args={}){
  const r=call(name,args)
  if(!r.ok)throw Error(r.message)
  return r
 }
 function stage(op){
  if(!p)throw Error('Open Project first, then select a study or create a part.')
  ask('propose',{document:p.document,baseRevision:p.revision,studyId:p.studyId,
   requestId:crypto.randomUUID(),operations:[op]})
 }
 function numbers(n){
  const items=parts.slice(-n).map(Number)
  if(parts.length<=n||!items.every(Number.isFinite))throw Error('Use /help to check the required numbers and units.')
  return items
 }
 const group=parts[0]
 switch(cmd.toLowerCase()){
  case '/help':return [
   'Local commands · no provider needed',
   '/inspect  Active Project inputs',
   '/view  Current workspace settings',
   '/bore or /bracket  Add an editable example',
   '/region Bore  Measure a named face group',
   '/show Bore  Locate a Project group',
   '/fix Xmin  Clamp translations',
   '/force Bore 1000 0 0  Add total XYZ force in N',
   '/pressure Bore 0.2  Add pressure in MPa',
   '/hole 24  Copy plate with new diameter in mm',
   '/result  Read a current cached result',
   'Use exact group names. Changes are staged for review.'
  ].join('\n')
  case '/view':{
   if(context.workspace==='project')return run('/inspect',context,call)
   const v=ask('inspect',{workspace:context.workspace}).view
   return [v.label,...v.controls.map(t=>t.label+' · '+t.value),v.scope].join('\n')
  }
  case '/inspect':{
   const {model:m,studyId}=ask('inspect')
   if(!m.study)return m.name+' · empty project. Use /bore or /bracket to start.'
   const lines=[m.name+' · #'+studyId+' '+m.study.name,
    m.part.name+' · '+m.part.nodes+' nodes · '+m.part.elements+' elements',
    'Case · '+(m.study.loadcase?'#'+m.study.loadcase+' ':'')+m.activeCase,'Regions · '+(m.groups.join(', ')||'none')]
   for(const q of m.supports)lines.push((q.group||'Nodes')+' · restraint '+q.values.map(v=>v??'free').join(' / ')+(q.basis?' (local)':''))
   for(const q of m.loads)lines.push((q.group||'Nodes')+' · '+q.kind+' '+(q.vector?.join(' / ')??q.value)+
    (q.kind==='traction'||q.kind==='pressure'?' MPa':q.kind==='nodal'?' per node':' N'))
   const fmt=v=>v.map(x=>+x.toPrecision(7)).join(' / ')
   for(const q of m.applied?.contributors||[])lines.push(q.group+' · '+q.kind+
    (q.areaMm2!=null?' over '+Number(q.areaMm2.toPrecision(7))+' mm²':'')+' → '+fmt(q.forceN)+' N')
   if(m.applied)lines.push('Input force · '+fmt(m.applied.forceN)+' N',
    'Input moment · '+fmt(m.applied.momentNmm)+' N·mm about ['+fmt(m.applied.originMm)+'] mm')
   if(m.nextCursor)lines.push('First page shown. Inspect all assignments in Project.')
   if(m.previewIssue)lines.push(m.previewIssue)
   return lines.join('\n')
  }
  case '/result':return JSON.stringify(ask('query_result').result,null,2)
  case '/region':{
   const r=ask('resolve_region',{group:parts.join(' ')}).region
   return r.group+' · '+r.facets+' facets · '+r.nodes+' nodes'+(r.areaMm2!=null?' · '+(+r.areaMm2.toPrecision(7))+' mm²':'')
  }
  case '/show':ask('focus',{group:parts.join(' ')});return 'Highlighted in Project.'
  case '/bracket':case '/bore':
   if(parts.length)throw Error('Examples take no arguments.')
   return stage({op:'example.add',example:cmd.slice(1).toLowerCase()})
  case '/force':return stage({op:'force.add',group:parts.slice(0,-3).join(' '),vector:numbers(3)})
  case '/pressure':return stage({op:'pressure.add',group:parts.slice(0,-1).join(' '),value:numbers(1)[0]})
  case '/fix':return stage({op:'support.add',group:parts.join(' '),values:[0,0,0]})
  case '/hole':
   if(parts.length!==1||!(Number(group)>0))throw Error('Enter a positive diameter in mm.')
   return stage({op:'geometry.edit',radius:Number(group)/2,copy:true})
  default:throw Error('Unknown local command. Type /help to list commands.')
 }
}
globalThis.GFEMAgentLocal={run}
})()

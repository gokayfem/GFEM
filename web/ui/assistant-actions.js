// Route typed requests. Only the dock's local review buttons get commit access.
;(()=>{
'use strict'
const error=(code,message)=>({ok:false,code,message})
function create(reviews){
 const owner=globalThis.GFEMAgentProject
 function context(){
  const current=GFEMAgentWorkspaces.current(), s=owner.read()
  return {...current,geometryVersion:current.workspace==='geometry'?GFEMGeometryStudio.version:undefined,project:s?{document:s.document,revision:s.revision,studyId:s.studyId,
   name:s.project.name,selection:s.selection,busy:s.busy,dirty:s.dirty}:null}
 }
 function call(name,args={},who={}){
  try{
   const s=owner.read(),target=who.context?.project
   if(!args||typeof args!=='object'||Array.isArray(args))return error('INVALID_INPUT','Expected a named argument object.')
   if(who.source==='omp'&&target?.document!==s?.document)
    return error('STALE_TARGET','The Project was opened or replaced. Start another turn.')
   if(name==='describe')return {ok:true,apiVersion:1,workspaces:GFEMAgentWorkspaces.describe(),
    projectOpen:!!s,compute:false,proposals:who.mode==='review',units:'Project uses mm, N, MPa, tonne, s. Other workspaces can differ.'}
   if(name==='find_material'){
    const query=typeof args.query==='string'&&Cards.compact(args.query.slice(0,100))
    if(!query||query.length<2)return error('INVALID_INPUT','Enter a material name or grade.')
    const cards=[]
    for(const c of materialRecords){
     if(!Cards.compact(c.name).includes(query))continue
     const {E,nu,rho}=c.props
     cards.push({name:c.name,origin:c.origin,E,nu,rho,source:c.source,...(c.status?{status:c.status,caution:c.caution}:{})})
     if(cards.length===8)break
    }
    return {ok:true,cards,units:{E:'MPa',rho:'tonne/mm³'},scope:'Built-in cards. Confirm the exact source and suitability before assigning.'}
   }
   if(name==='stage_geometry'){
    if(who.source!=='omp'||who.mode!=='review'||who.context?.workspace!=='geometry'||GFEMAgentWorkspaces.current().subpage)
     return error('READ_ONLY','Open Geometry Generation and use OMP in Review mode.')
    return GFEMGeometryStudio.stage(args.recipe,who.context.geometryVersion,who.active)
   }
   if(name==='inspect'&&args.workspace==='geometry')return {ok:true,view:GFEMAgentWorkspaces.inspect('geometry'),geometry:GFEMGeometryStudio.inspect()}
   if(name==='request_compute')return error('COMPUTE_DISABLED','The assistant cannot start computations. It can read existing results.')
   if(name==='review_status')return {ok:true,...reviews.status(args.proposalId,who.source)}
   if(name==='inspect'&&args.workspace&&args.workspace!=='project')
    return {ok:true,view:GFEMAgentWorkspaces.inspect(args.workspace)}
   if(name==='locate'){
    if(who.mode!=='review')return error('READ_ONLY','Switch to Review to highlight controls.')
    GFEMAgentWorkspaces.locate(args.workspace,args.control)
    return {ok:true,control:args.control}
   }
   if(!s)return error('NO_PROJECT','Open Project manually to inspect or edit it. Other workspaces can be inspected by name.')
   const {project:p,document,revision}=s
   const studyId=args.studyId??target?.studyId??s.studyId
   if(studyId!=null&&!p.studies.some(st=>st.id===studyId))return error('STALE_TARGET','No such study in this project.')
   const ref={document,revision,studyId}
   if(name==='inspect')return {ok:true,...ref,busy:s.busy,dirty:s.dirty,
    selection:s.studyId===studyId?s.selection:null,model:GFEMAgentRead.inspect(p,studyId,args.cursor??0)}
   if(name==='resolve_region')return {ok:true,...ref,region:GFEMAgentRead.region(p,studyId,args.group)}
   if(name==='query_result'||name==='compare_results'){
    const a=owner.result(studyId)
    if(!a)return error('NO_RESULT','No current result for that study. The assistant cannot run a solve.')
    if(name==='query_result')return {ok:true,...ref,result:GFEMAgentResults.query(a)}
    const b=owner.result(args.otherStudyId)
    if(!b)return error('NO_RESULT','Both studies need current results.')
    const x=GFEMProject.resolve(p,studyId),y=GFEMProject.resolve(p,args.otherStudyId)
    if(x.study.kind!==y.study.kind)return error('INCOMPATIBLE','Choose two studies of the same kind.')
    return {ok:true,...ref,otherStudyId:args.otherStudyId,comparison:GFEMAgentResults.compare(a,b)}
   }
   if(name!=='propose'&&name!=='focus')return error('UNKNOWN_TOOL','Unknown GFEM tool.')
   if(who.mode!=='review')return error('READ_ONLY','Switch to Review before asking for changes.')
   if(target&&target.revision!==revision)return error('STALE_TARGET','Project inputs changed during this turn. Ask again.')
   if(name==='focus'){
    if(who.source==='mcp'&&(args.document!==document||args.baseRevision!==revision))
     return error('STALE_TARGET','Inspect Project first and supply document and baseRevision.')
    owner.focus(studyId,args.group)
    return {ok:true,...ref,group:args.group}
   }
   if(args.document!==document||args.baseRevision!==revision)
    return error('STALE_TARGET','Inspect the current Project document and revision before proposing.')
   if(who.source==='omp'&&studyId!==target?.studyId)
    return error('STALE_TARGET','Select the intended study in Project before proposing edits.')
   return {ok:true,...reviews.stage({...args,studyId},who.source)}
  }catch(e){return error(typeof e.code==='string'?e.code:'INVALID_INPUT',String(e.message||e).slice(0,700))}
 }
 return {context,call}
}
globalThis.GFEMAgentActions={create}
})()

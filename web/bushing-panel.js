;(()=>{
'use strict'
const unit=v=>{
 const n=Math.hypot(...v)
 return n>0&&Number.isFinite(n)?v.map(x=>x/n):null
}
globalThis.bushingPanel=function({p,ts,data,model,list,cap,label,input,make,changed,props}){
 if(!ts.includes('Bushing2'))return
 const base=model.props??{},isBase=data===base
 const named=e=>e.material==null?undefined:model.materials?.[e.material]
 const scope=model.elements.filter(e=>isBase||named(e)===data)
 const cells=scope.filter(e=>e.type==='Bushing2')
 if(!cells.length)return
 const affects=(e,key)=>e.props?.[key]==null&&(!isBase||named(e)?.[key]==null)
 const effective=(e,key)=>e.props?.[key]??named(e)?.[key]??base[key]
 const reject=(a,old,msg)=>{
  a.value=old
  a.setCustomValidity(msg+' Previous value restored.')
  a.reportValidity()
  a.setCustomValidity('')
 }
 function validAxis(key,v){
  if(v&&!unit(v))return false
  return cells.every(e=>{
   if(!affects(e,key))return true
   const read=k=>k===key?v:effective(e,k)
   const ref=read('ref')
   if(!ref)return true
   const [a,b]=e.nodes.map(i=>model.nodes[i])
   const x=unit(read('dir')??b.map((w,i)=>w-a[i]))??[1,0,0]
   const y=unit(ref)
   return y&&Math.hypot(...x.map((w,i)=>w*y[(i+1)%3]-x[(i+1)%3]*y[i]))>1e-9
  })
 }
 function vector(key,title,initial,stiffness){
  const row=make(p,'div','','ehoriz')
  for(const [i,axis] of ['X','Y','Z'].entries()){
   const r=make(row,'label',axis)
   const control=input(r,initial[i],a=>{
    const old=data[key]??initial,v=a.valueAsNumber
    if(!Number.isFinite(v)||stiffness&&v<=0)
     return reject(a,old[i],stiffness?'Enter a positive stiffness.':'Enter a finite component.')
    const next=old.slice()
    next[i]=v
    if(!stiffness&&!validAxis(key,next))
     return reject(a,old[i],'Use nonzero, nonparallel axis vectors.')
    data[key]=next
    changed()
   })
   control.setAttribute('aria-label',title+' '+axis)
  }
 }
 for(const [key,title,unitName,fallback] of [['kt','Translation','N/mm',1000],['kr','Rotation','N·mm/rad',100000]]){
  if(!cells.some(e=>affects(e,key)))continue
  cap(p,'Bushing · '+title+' · '+unitName)
  vector(key,title,data[key]??base[key]??Array(3).fill(fallback),true)
 }
 cap(p,'Bushing · local axes')
 for(const [key,title,shared] of [['dir','Local X',['Ground1','Spring2']],['ref','Y reference',['Beam2','BeamT2']]]){
  if(!cells.some(e=>affects(e,key))){
   make(p,'small',title+' is set by material or element overrides.')
   continue
  }
  if(scope.some(e=>shared.includes(e.type)&&affects(e,key))){
   make(p,'small',title+' is shared with other members. Set it per bushing in JSON.')
   continue
  }
  const inherited=!isBase?base[key]:undefined
  const custom=data[key]!=null
  const menu=list(p,title,[['auto',inherited?'Inherit base':'Automatic'],['custom','Custom vector']],custom?'custom':'auto',mode=>{
   if(mode==='auto'){
    if(!validAxis(key,inherited))return reject(menu,'custom','Automatic axes would be parallel.')
    delete data[key]
   }else{
    const options=key==='dir'?[[1,0,0],[0,1,0],[0,0,1]]:[[0,1,0],[0,0,1],[1,0,0]]
    const v=[inherited,...options,[1,1,1]].find(v=>v&&validAxis(key,v))
    if(!v)return reject(menu,'auto','Set axes for individual bushings in JSON.')
    data[key]=v.slice()
   }
   changed();props()
  })
  if(custom)vector(key,title,data[key],false)
 }
 make(p,'small','Automatic X follows the chord or global X for coincident nodes. Y is projected perpendicular to X. Vector components use global coordinates.')
}
})()

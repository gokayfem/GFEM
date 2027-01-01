const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)],clone=v=>structuredClone(v)
const fmt=x=>Math.abs(x)<1e-9?'0':String(+x.toPrecision(5))
let p=preset(8),tab='stress',sel=0,state,undoStack=[]
const kinds={bearing:'Bearing force',total:'Total force',traction:'Traction',pressure:'Pressure',remote:'Remote force',couple:'Moment'}
const holeNames=['+Y','+Z','−Y','−Z']
const unit=k=>({bearing:'N',total:'N',traction:'MPa',pressure:'MPa',remote:'N',couple:'N·m'}[k])
function undoPoint(){
 undoStack.push([clone(p),sel,tab]); if(undoStack.length>30)undoStack.shift()
 $('example').value=5
}
function update(fn){undoPoint();fn();refresh()}
function menu(name,id,choices,value){
 return '<label>'+name+'<select id="'+id+'">'+Object.entries(choices).map(([key,str])=>'<option value="'+key+'" '+(String(value)===key?'selected':'')+'>'+str+'</option>').join('')+'</select></label>'
}
function staticQuantity(id){
 if(id==='val'){
  const u=unit(p.loads[sel].type)
  return [u==='N'?'force':u==='MPa'?'stress':'moment',u]
 }
 if(id==='E'||id==='tipE')return ['stress','GPa']
 if(id==='rho'||id==='tiprho')return ['density','kg/m³']
 if(id==='bearingAngle')return ['angle','°']
 if(id==='temp')return ['deltaTemperature','K']
 if(/^(geo_|move\d|off\d|pin_(dx|dy|gap)$|stroke$)/.test(id))return ['length','mm']
}
function staticInput(id){
 const spec=staticQuantity(id)
 return spec?'type=text spellcheck=false data-kind="'+spec[0]+'" data-unit="'+spec[1]+'" title="Default '+spec[1]+' · optional case-sensitive unit suffix"':'type=number step=any'
}
function staticNumber(el){
 if(!el.dataset.kind)return el.valueAsNumber
 try{
  const number=GFEMQuantity.parse(el.value,el.dataset.kind,el.dataset.unit)
  el.value=String(number)
  el.removeAttribute('aria-invalid')
  el.setCustomValidity('')
  return number
 }catch(e){
  el.setAttribute('aria-invalid','true')
  el.setCustomValidity(e.message)
  return NaN
 }
}
function box(name,id,v){return '<label>'+name+'<input id="'+id+'" '+staticInput(id)+' value="'+(Number.isFinite(v)?v:'')+'"></label>'}
const row=(...items)=>'<div class=inline>'+items.join('')+'</div>'
function panel(){GFEMFocus.keep($('editor'),buildPanel)}
function buildPanel(){
 all('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab))
 let s='',l=p.loads[sel]
 if(tab==='mat'){
  s='<button data-catalog=lab>Material library…</button><small id=mainCard></small>'+menu('Illustrative preset','sample',['Choose a set','Aluminum-like','Steel-like','Polymer-like'],0)+row(box('Modulus · GPa','E',p.E),box('Poisson ratio','nu',p.nu))+row(box('Density · kg/m³','rho',p.rho),box('Expansion · µm/(m·K)','alpha',p.alpha))+'<small>Linear isotropic elasticity. Density drives self-weight. Expansion acts on the temperature increment in Loads. No strength or yield check.</small>'
  s+='<hr><label><input id=split type=checkbox '+(p.tip?'checked':'')+'> Second material · '+(p.flange?'hub':'second half')+'</label>'
  if(p.tip)s+='<button data-catalog=tip>Material library…</button><small id=tipCard></small><small>Bonded interface · shared nodes</small>'+row(box('E · GPa','tipE',p.tip.E),box('Poisson ratio','tipnu',p.tip.nu))+row(box('Density · kg/m³','tiprho',p.tip.rho),box('Expansion · µm/(m·K)','tipalpha',p.tip.alpha))
 }else if(tab==='bc'){
  let modes={clamp:'Clamp',slide:'Axial restraint + 3 locator DOFs',stroke:'Axial restraint + opposite-end motion',roller:'Normal restraint only',free:'Free body'}
  let hints={clamp:'Locks X, Y and Z on the selected end. Prevents lateral contraction there.',slide:'Locks X over the selected end. Locks Y and Z at the center and Z at the +Y midpoint. Allows uniform contraction. These locators can carry real reactions.',stroke:'Uses the axial restraint and three locator DOFs. Prescribes global X displacement on the other end. Enter zero to restrain thermal extension.',roller:'Locks X only. Y and Z translations and rotation about X remain free.',free:'No displacement constraint. All six rigid motions remain free.'}
  if(isPart()){
   delete modes.slide;delete modes.stroke;modes.roller='X restraint only'
   hints.clamp='Locks every component on the entire region. Local stresses depend on this idealization.'
   hints.roller='Locks X only. Tangential motion remains underconstrained.'
   modes.bushing=p.link?'Bonded bushing':'Elastic mount'
   hints.bushing='Grounded springs per unit surface area. Positive stiffness is required in all three directions. The mount carries tension and compression.'
   if(p.link){
    modes.pin='Clamp + driven rigid pin'
    hints.pin='The opposite bore receives a frictionless pin. Travel beyond radial clearance can engage it. Contact normals are fixed and pressure is proportional to penetration. Additional loads still act.'
   }
  }
  modes.custom='Custom · set each end component'
  hints.custom='Unchecked components are free. Check an axis and enter 0 to hold it or a signed displacement in mm. Applies to every node on that end. No point locators.'
  s=menu('Support behavior','bc',modes,p.bc)+(['free','custom'].includes(p.bc)?'':menu(p.bc==='pin'?'Clamped bore':'Support region','base',isPart()?label.slice(0,2):['Root · x = 0 mm','Tip · x = 120 mm'],p.base))+(p.bc==='stroke'?box('Other end · imposed X motion (mm)','stroke',p.stroke):'')
  if(p.bc==='pin'){
   s+='<strong>Driven pin · '+label[1-p.base]+'</strong>'+row(box('Travel X · mm','pin_dx',p.pin.dx),box('Travel Y · mm','pin_dy',p.pin.dy))
   s+=row(box('Radial gap · mm','pin_gap',p.pin.gap),box('Penalty · N/mm³','pin_stiff',p.pin.stiff))
  }
  if(p.bc==='bushing'){
   s+='<strong>Stiffness · N/mm³</strong>'+row(...(p.link?['Radial','Tangent','Axial Z']:['Global X','Global Y','Global Z']).map((v,i)=>box(v,'mount'+i,p.mount[i])))
  }
  if(p.flange&&(p.bc==='custom'||p.base===0&&p.bc!=='free')){
   s+='<strong>Supported holes</strong>'+row(...holeNames.map((h,i)=>'<label><input type=checkbox id="hole'+i+'" '+(p.holes?.[i]===false?'':'checked')+'>'+h+'</label>'))
   s+='<small>Uncheck a hole to release its support. Surface loads are unchanged. See Balance for individual reactions.</small>'
  }
  if(p.bc==='custom')for(let end of [0,1]){
   s+='<strong>'+label[end]+' · mm</strong>'+row(...A(3,k=>{
    let i=3*end+k,val=p.custom[i]
    return '<div style="flex:1;min-width:0"><label><input type=checkbox id="hold'+i+'" '+(val===null?'':'checked')+'>'+'XYZ'[k]+'</label><input aria-label="'+label[end]+' '+'XYZ'[k]+' mm" '+staticInput('move'+i)+' id="move'+i+'" '+(val===null?'disabled placeholder="Free"':'')+'></div>'
   }))
  }
  s+='<div class=note>'+hints[p.bc]+'</div>'
  if(['free','roller'].includes(p.bc))s+='<p><button id=repair>' +(isPart()?'Clamp this region':'Use axial restraint + locators')+ '</button></p>'
 }else if(tab==='force'){
  s=row(l?menu('Active load','sel',p.loads.map((x,i)=>(i+1)+' · '+kinds[x.type]+' · '+label[x.side]),sel):'<small>No surface loads</small>','<button id=add '+(p.loads.length>=8?'disabled':'')+'>+ Add</button>'+(l?'<button id=del>Remove</button>':''))
  if(l){
   const t=l.type
   s+='<hr>'+row(menu('Type','type',p.link?kinds:Object.fromEntries(Object.entries(kinds).slice(1)),t),menu('Region','side',t==='bearing'?label.slice(0,2):label,l.side))
   s+=row(box('Signed value · '+unit(t),'val',l.val),t==='bearing'?box('Angle · degrees','bearingAngle',l.angle??0):t==='pressure'?'':menu('Global axis','dir',['X','Y','Z'],l.dir))
   if(t==='remote')s+=row(...'XYZ'.split('').map((k,i)=>box('Offset '+k+' · mm','off'+i,l.offset[i])))
   s+='<small>'+({bearing:'Angle runs from +X toward +Y. A negative force reverses direction. Cosine pressure acts on the loaded half only. This force is prescribed independently of clearance.',total:'The selected region shares one force in proportion to area.',pressure:'Positive pressure pushes inward along each local face normal. Negative pressure pulls outward.',traction:'Force per unit reference area in a fixed global direction.',couple:'Right-hand rule. A balanced distribution delivers torque with zero net force.',remote:'Offset from the area centroid. Preserves the resultant and moment without making the face rigid.'}[t])+' Changing type resets the magnitude to zero.</small>'
  }
  s+='<hr>'+row(box('Uniform ΔT · K','temp',p.temp),'<label style="padding-bottom:14px"><input type=checkbox id=weight '+(p.weight?'checked':'')+'>Gravity · −Z</label>')
 }
 $('editor').innerHTML=s
 if(tab==='bc'&&p.bc==='custom')p.custom.forEach((val,i)=>{if(val!==null)$('move'+i).value=val})
 for(const [id,data] of [['mainCard',p],['tipCard',p.tip]]){
  if($(id)&&typeof data?.catalog?.name==='string')$(id).textContent=data.catalog.name+' · '+data.catalog.origin+(data.catalog.missingExpansion?' · Expansion unspecified':'')
 }
 for(let el of all('#editor select,#editor input'))el.onchange=()=>{
  let k=el.id,v=el.value
  if(k==='sel'){sel=+v;panel();syncShell();paint();return}
  if(k==='sample'&&+v===0)return
  undoPoint()
  if(['sample','E','nu','rho','alpha'].includes(k)||k.startsWith('tip')){
   const second=k.startsWith('tip'),data=second?p.tip:p,id=second?'tipCard':'mainCard'
   const missing=data.catalog?.missingExpansion&&k!=='sample'&&!k.endsWith('alpha')
   delete data.catalog
   if(missing)data.catalog={name:'Custom',origin:'Edited',missingExpansion:true}
   if($(id))$(id).textContent=missing?'Custom · Expansion unspecified':''
  }
  if(k==='split'){if(el.checked)p.tip={E:210,nu:.3,rho:7850,alpha:12};else delete p.tip;refresh();return}
  if(k.startsWith('tip')){p.tip[k.slice(3)]=staticNumber(el);refresh(false);return}
  if(k.startsWith('hold')){p.custom[+k.slice(4)]=el.checked?0:null;refresh();return}
  if(k.startsWith('hole')){(p.holes??=[true,true,true,true])[+k.slice(4)]=el.checked;refresh(false);return}
  if(k==='bc'&&v==='custom'&&!p.custom)p.custom=A(6,i=>p.bc==='clamp'&&Math.floor(i/3)===p.base?0:null)
  if(k==='bc'&&v==='pin'&&!p.pin)p.pin=preset(8).pin
  if(k==='bc'&&v==='bushing'&&!p.mount)p.mount=preset(11).mount
  if(k==='bearingAngle')l.angle=staticNumber(el)
  else if(k.startsWith('pin_'))p.pin[k.slice(4)]=staticNumber(el)
  else if(k.startsWith('mount'))p.mount[+k.slice(5)]=el.valueAsNumber
  else if(k.startsWith('move'))p.custom[+k.slice(4)]=staticNumber(el)
  else if(k==='type'){l.type=v;l.val=0;l.offset=V();if(v==='bearing'){l.angle=0;if(l.side>1)l.side=1-p.base}}
  else if(k==='sample')[p.E,p.nu,p.rho,p.alpha]=[null,[70,.3,2700,23],[210,.3,7850,12],[3,.35,1200,75]][v]
  else if(k.startsWith('off'))l.offset[+k.slice(3)]=staticNumber(el)
  else if(['side','dir','val'].includes(k))l[k]=k==='val'?staticNumber(el):+v
  else p[k]=k==='weight'?el.checked:k==='bc'?v:k==='base'?+v:staticNumber(el)
  refresh(el.tagName==='SELECT')
 }
 if($('add'))$('add').onclick=()=>update(()=>{sel=p.loads.length;p.loads.push(entry('total',1-p.base,0))})
 if($('del'))$('del').onclick=()=>update(()=>{p.loads.splice(sel,1);sel=Math.max(0,sel-1)})
 if($('repair'))$('repair').onclick=()=>update(()=>p.bc=isPart()?'clamp':'slide')
}
function ledger(){
 let {m,applied}=state,s=''
 function line(name,[f,t],a){
  s+='<tr><td>'+name+'</td><td>'+(a?fmt(a):'—')+'</td>'+[...f,...mul(t,.001)].map(x=>'<td>'+fmt(x)+'</td>').join('')+'</tr>'
 }
 applied.forEach((q,i)=>{let l=p.loads[i];line((i+1)+' · '+kinds[l.type]+' · '+label[l.side]+' · '+fmt(l.val)+' '+unit(l.type),q.actual,q.area)})
 if(p.weight)line('Self-weight',wrench(m.X,state.body))
 line('Applied total',state.force)
 if(!state.blocked){
  for(let i of ['custom','stroke','pin'].includes(p.bc)?[0,1]:[p.base]){
   let k=i*9*p.n
   if(state.holes&&i===0){
    state.holes.forEach((ids,h)=>line('Hole '+holeNames[h]+(p.holes?.[h]===false?' · released':' reaction'),wrench(ids.map(j=>m.X[j]),ids.map(j=>state.R[j]))))
    continue
   }
   line(label[i]+(p.bc==='pin'&&i!==p.base?' · pin on link':' reactions'),state.ends?wrench(state.ends[i].map(j=>m.X[j]),state.ends[i].map(j=>state.R[j])):wrench(m.X.slice(k,k+9),state.R.slice(k,k+9)))
  }
  line('Applied + reactions',state.force.map((x,i)=>add(x,state.reaction[i])))
 }
 $('ledger').innerHTML='<h3>Force and moment balance</h3><small>Global axes · moments about the origin (0, 0, 0) · ΔT enters as thermal strain · display rounded</small><div class=scroll><table><thead><tr>'+['Source','Area mm²','Fx N','Fy N','Fz N','Mx N·m','My N·m','Mz N·m'].map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+s+'</tbody></table></div>'
}
function refresh(render=true){
 syncGeometry();$('undo').disabled=!undoStack.length
 if(render)panel();$('field').value=fieldId();
 let msg=$('status')
 try{
  state=solve(p);$('save').disabled=false
  msg.className=''
  if(state.blocked){
   if(['stress','def','contact'].includes(tab)){tab='bc';panel()}
   let desc=state.modes.map(v=>v.flatMap((a,k)=>Math.abs(a)>1e-8?[(k<3?'translation ':'rotation about ')+'XYZ'[k%3]]:[]).join(' coupled with '))
   msg.className='err';msg.textContent='Solve blocked. Free motions include '+desc.join(', ')+'. Review Support. No springs have been added.'
   $('field').value=0;$('stats').textContent='Preview only · no deformation or reactions'
  }else{
   const warn=[]
   if(p.bc==='pin'&&Math.hypot(p.pin.dx,p.pin.dy)>.025*(p.base===0?(p.eye?.small??14):(p.eye?.large??20)))warn.push('Pin travel exceeds 5% of the bore radius. Fixed contact normals may be inaccurate.')
   if(p.bc==='pin'&&!state.active)warn.push('Pin disengaged. No compressive contact force.')
   if(p.bc==='pin'&&state.penetration>.05*Math.max(.001,Math.hypot(p.pin.dx,p.pin.dy)))warn.push('Check penetration relative to travel. Review penalty stiffness.')
   if(state.shared.length)warn.push(state.shared.length+' loaded components are restrained. That part of the load enters the reactions directly.')
   if(state.maxGrad>.02)warn.push('Large displacement gradient. Check the small-deformation assumption.')
   if(p.nu>.45||p.tip?.nu>.45)warn.push('Near incompressibility can make these bricks overly stiff.')
   msg.className=warn.length?'warn':''
   msg.textContent='Discrete balance passed · free residual '+state.res.toExponential(1)+' N. Mesh convergence unchecked. '+warn.join(' ')
   state.dmax=Math.max(...state.U.map(norm));state.smax=Math.max(...state.vm)
   $('stats').innerHTML=[['Max nodal motion',fmt(1000*state.dmax)+' µm'],['Max sampled Mises',fmt(state.smax)+' MPa'],['Restrained DOFs',state.fix.reduce((a,b)=>a+b,0)+' / '+state.fix.length]].map(([k,v])=>'<div><label>'+k+'</label><strong>'+v+'</strong></div>').join('')
  }
  $('field').disabled=!!state.blocked;ledger()
 }catch(e){
  const invalid=document.querySelector('#lab [data-kind][aria-invalid=true]')
  msg.className='err';msg.textContent=(invalid?.validationMessage||e.message)+' Correct the input or choose Undo.'
  state=null;$('stats').textContent='Invalid input';$('ledger').innerHTML='';$('save').disabled=true
 }
 stopRefinement();$('refinement').textContent=''
 $('refine').disabled=$('native').disabled=$('vtk').disabled=!state||!!state.blocked
 resetProbe();syncShell();paint()
}
all('[data-page]').forEach(b=>b.onclick=()=>{
 all('[data-page]').forEach(t=>{
  t.classList.toggle('on',t===b)
  if(t===b)t.setAttribute('aria-current','page')
  else t.removeAttribute('aria-current')
 })
 all('main>section').forEach(e=>e.hidden=e.id!==b.dataset.page)
 document.querySelector("main").scrollTo(0,0)
 resize()
})
$('n').onchange=e=>update(()=>p.n=+e.target.value)
$('undo').onclick=()=>{[p,sel,tab]=undoStack.pop();$('example').value=5;refresh()}
$('save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));a.download='thermoelastic-case.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 try{
  let f=e.target.files[0];if(!f)return
  need(f.size<32768,'Case file too large.')
  let q=JSON.parse(await f.text());validate(q);solve(q);update(()=>{p=q;sel=0;tab='stress';resetView()})
 }catch(x){$('status').textContent='Could not load case. '+x.message; $('status').className='error'; $('summaryLine').textContent=$('status').textContent;showDock('status')}e.target.value=''
}


function downloadText(filename,str){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([str],{type:'text/plain'}))
 a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('native').onclick=()=>downloadText('model.gfem',toNative(p,state))
$('vtk').onclick=()=>downloadText('results.vtu',toVTU(state))
// Runs in the engine worker, or on the page when workers are unavailable.
function refinementRow(r,c){
 return [r.m.H.length,1e3*Math.max(...r.U.map(norm)),Math.max(...r.vm),r.energy/1000,r.res.toExponential(2),...(c.bc==='pin'?[Math.max(...r.pressure),r.penetration*1e3,norm(sum(r.ends[1-c.base].map(i=>r.R[i])))]:[])]
}
let refinementJob=null
function stopRefinement(){
 refinementJob?.worker?.terminate();refinementJob=null
 $('refinement').removeAttribute('aria-busy')
}
$('refine').onclick=()=>{
 const el=$('refinement')
 showDock('refinement')
 if(refinementJob)return
 const job=refinementJob={worker:null},c=clone(p),base=state,steps=levels(),rows=[]
 const head='<table><thead><tr><th>Cells</th><th>Max nodal motion · µm</th><th>Peak sampled von Mises · MPa</th><th>Elastic energy · J</th><th>Free residual · N</th>'+(c.bc==='pin'?'<th>Pin peak · MPa</th><th>Penetration · µm</th><th>Pin force · N</th>':'')+'</tr></thead><tbody>'
 const fail=message=>{if(job!==refinementJob)return;stopRefinement();el.textContent=message}
 const show=()=>{
  const done=rows.length===steps.length
  if(done)stopRefinement()
  el.innerHTML=head+rows.map(r=>'<tr>'+r.map((v,i)=>'<td>'+(i&&i!==4?fmt(v):v)+'</td>').join('')+'</tr>').join('')+'</tbody></table><small>'+(done?'Curved boundaries are resampled. Bar refinement is axial only. This comparison does not certify convergence.':'Comparing mesh resolutions · '+rows.length+' of '+steps.length+' solved…')+'</small>'
 }
 let known
 try{known=refinementRow(base,c)}catch(e){return fail(e.message)}
 const add=row=>{if(job!==refinementJob)return;rows.push(row);show()}
 async function local(){
  job.worker?.terminate();job.worker=null
  try{
   while(job===refinementJob){
    await new Promise(r=>setTimeout(r,30))
    if(job!==refinementJob)return
    const n=steps[rows.length]
    add(n===c.n?known:refinementRow(solve({...c,n}),c))
   }
  }catch(e){fail(e.message)}
 }
 el.setAttribute('aria-busy','true')
 show()
 try{
  const source='\n;const refinementRow='+refinementRow+';self.onmessage=({data:{c,steps,known}})=>{try{for(const n of steps)postMessage({row:n===c.n?known:refinementRow(solve({...c,n}),c)})}catch(e){postMessage({error:String(e?.message??e)})}}'
  const url=URL.createObjectURL(new Blob([$('elengine').textContent,source],{type:'application/javascript'}))
  try{job.worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
  // Retry on the page so a genuine solver error is reported as before.
  job.worker.onmessage=({data})=>data.error===undefined?add(data.row):job===refinementJob&&local()
  job.worker.onmessageerror=job.worker.onerror=e=>{e.preventDefault?.();if(job===refinementJob&&job.worker)local()}
  job.worker.postMessage({c,steps,known})
 }catch(e){local()}
}


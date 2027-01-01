// Sparse affine elimination. Global displacements are offset + rows * q.
;(()=>{
'use strict'
function check(ok,msg){if(!ok)throw Error(msg)}
function finite(x){
 check(Number.isFinite(x),'Nonfinite constraint arithmetic. Rescale the equations.')
 return x
}
function reduceEquations({m,n,index,fixed,d,X,cells,targets}){
 const constrained=new Uint32Array(fixed),offset=new Float64Array(n)
 for(let i=0;i<n;i++)if(fixed[i])offset[i]=d[i]
 const pivots=new Map(),order=[]
 let work=0,storage=0
 function budget(cost,entries=0){
  work+=cost;storage+=entries
  check(work<=2e7&&storage<=1e6,'Constraint work or storage limit exceeded.')
 }
 function node(i,path){
  check(Number.isInteger(i)&&i>=0&&i<index.length,path+' has an invalid node.')
  return index[i]
 }
 function dof(i,j,path){
  check(Number.isInteger(j)&&j>=0&&j<6,path+' requires component 0 through 5.')
  const h=node(i,path)[j]
  check(h>=0,path+' references inactive component '+j+' at node '+i+'.')
  return h
 }
 function add(row,h,v){
  const a=row.get(h)??0,b=finite(a+v)
  // Remove roundoff from cancellation without trimming small physical terms.
  if(Math.abs(b)<=64*Number.EPSILON*Math.max(Math.abs(a),Math.abs(v)))row.delete(h)
  else row.set(h,b)
 }
 function equation(terms,value,path,preferred){
  budget(terms.length+1)
  const row=new Map()
  for(const [h,a] of terms)add(row,h,a)
  check(row.size,path+' has no nonzero terms.')
  let scale=Math.abs(value)
  function shift(v){
   value=finite(value-v);scale=finite(scale+Math.abs(v))
  }
  for(const [h,a] of row){
   constrained[h]=1
   if(fixed[h]){shift(a*d[h]);row.delete(h)}
  }
  // Substitute earlier pivots in insertion order. Each depends only on
  // later pivots and free variables, even when equations form cycles.
  let pivot
  while(row.size){
   budget(row.size)
   let first
   pivot=undefined
   for(const [h,a] of row){
    const p=pivots.get(h)
    if(p&&(!first||p.rank<first.rank))first=p
    if(pivot===undefined||Math.abs(a)>Math.abs(row.get(pivot)))pivot=h
   }
   if(!first)break
   const a=row.get(first.h)
   row.delete(first.h)
   shift(a*offset[first.h])
   budget(first.row.size)
   for(const [h,b] of first.row)add(row,h,a*b)
  }
  if(!row.size){
   check(Math.abs(value)<=1e-12*scale,path+' conflicts with previous constraints.')
   return
  }
  if(row.has(preferred))pivot=preferred
  const a=row.get(pivot)
  row.delete(pivot)
  offset[pivot]=finite(value/a)
  for(const [h,b] of row)row.set(h,finite(-b/a))
  budget(0,row.size)
  pivots.set(pivot,{h:pivot,rank:order.length,row})
  order.push(pivot)
 }
 for(const [k,s] of (m.supports||[]).entries()){
  if(!('basis' in s))continue
  const B=s.basis,path='supports['+k+'].basis'
  check(Array.isArray(B)&&B.length===3,path+' requires three direction rows.')
  for(let i=0;i<3;i++){
   const r=B[i]
   check(Array.isArray(r)&&r.length===3&&[...r].every(Number.isFinite),path+' requires finite XYZ rows.')
   for(let j=0;j<=i;j++)
    check(Math.abs(r.reduce((a,x,l)=>a+x*B[j][l],0)-Number(i===j))<1e-9,path+' must be orthonormal.')
  }
  for(const i of targets(s))s.values.forEach((v,j)=>{
   if(v===null)return
   const terms=[]
   B[j%3].forEach((a,l)=>{if(a!==0)terms.push([dof(i,j-j%3+l,path),a])})
   equation(terms,v,path)
  })
 }
 const eq=m.equations===undefined?[]:m.equations
 check(Array.isArray(eq),'equations must be an array.')
 for(const [k,e] of eq.entries()){
  const path='equations['+k+']'
  check(e&&typeof e==='object'&&!Array.isArray(e)&&['linear','tie','rigid'].includes(e.kind),path+' requires kind linear, tie or rigid.')
  const keys=e.kind==='linear'?['kind','terms','value']:['kind','master','slave']
  for(const key of Object.keys(e))check(keys.includes(key),path+'.'+key+' is unsupported.')
  if(e.kind==='linear'){
   check(Array.isArray(e.terms)&&e.terms.length&&e.terms.length<=1e5,path+' requires 1 to 100000 terms.')
   check(!('value' in e)||Number.isFinite(e.value),path+'.value must be finite.')
   const terms=[]
   for(const t of e.terms){
    check(Array.isArray(t)&&t.length===3&&Number.isFinite(t[2]),path+' requires [node, component, finite coefficient].')
    terms.push([dof(t[0],t[1],path),t[2]])
   }
   equation(terms,e.value??0,path)
  }else{
   const {master:a,slave:b}=e
   node(a,path);node(b,path)
   check(a!==b,path+' requires distinct master and slave nodes.')
   const r=X[b].map((v,j)=>v-X[a][j])
   index[b].forEach((h,j)=>{
    if(h<0)return
    const terms=[[h,1],[dof(a,j,path),-1]]
    // u_slave - u_master + r cross theta_master = 0
    if(e.kind==='rigid'&&j<3){
     const p=(j+1)%3,q=(j+2)%3
     if(r[p]!==0)terms.push([dof(a,3+q,path),r[p]])
     if(r[q]!==0)terms.push([dof(a,3+p,path),-r[q]])
    }
    equation(terms,0,path,h)
   })
  }
 }
 let count=0
 const rows=Array.from(fixed,(f,h)=>f||pivots.has(h)?[]:[[count++,1]])
 for(const h of order.reverse()){
  const out=new Map()
  for(const [i,a] of pivots.get(h).row){
   offset[h]=finite(offset[h]+a*offset[i])
   budget(rows[i].length)
   for(const [j,b] of rows[i])add(out,j,a*b)
  }
  budget(0,out.size)
  rows[h]=[...out]
 }
 // Bound the projected element graph and the T' K T assembly loops.
 let length=0,products=0
 for(const {h} of cells){
  const size=h.reduce((s,i)=>s+rows[i].length,0)
  length+=size;products+=size*size
  check(length<=3e6&&products<=2e8,'Constraint projection cost limit exceeded.')
 }
 return {rows,count,offset,constrained,dependent:order}
}
if(typeof module!=='undefined')module.exports=reduceEquations
else globalThis.reduceEquations=reduceEquations
})()

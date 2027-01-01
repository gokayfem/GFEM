// Private worker transport. Replace large rectangular tables with two
// transferable buffers. Retain ragged and mixed tables in the ordinary
// structured clone, and reconstruct plain arrays on demand for the viewer.
;(() => {
const fields=['U','R','f','fixed','inertiaAndDamping','samples','U','applied','reactions']
const owner=(r,k,i)=>k===5?r.results[i]:k===6?r.timeline[i]:r
function pack(result){
 const layouts=[]
 let size=0
 function add(k,i){
  const a=owner(result,k,i)?.[fields[k]]
  if(!Array.isArray(a)||!Array.isArray(a[0])||!a[0].length)return
  const w=a[0].length
  for(const row of a){
   if(!Array.isArray(row)||row.length!==w)return
   for(let j=0;j<w;j++)if(typeof row[j]!=='number')return
  }
  layouts.push(k,i,a.length,w)
  size+=a.length*w
 }
 for(const k of [0,1,2,3,4,7,8])add(k,0)
 for(let i=0;i<(result.results?.length||0);i++)add(5,i)
 for(let i=0;i<(result.timeline?.length||0);i++)add(6,i)
 if(size<5000)return {}
 const blocks=new Uint32Array(layouts),values=new Float64Array(size)
 let pos=0
 for(let j=0;j<blocks.length;j+=4){
  const k=blocks[j],target=owner(result,k,blocks[j+1])
  for(const row of target[fields[k]])for(let t=0;t<row.length;t++)values[pos++]=row[t]
 }
 // This worker owns a finished result and will never read it again.
 for(let j=0;j<blocks.length;j+=4)owner(result,blocks[j],blocks[j+1])[fields[blocks[j]]]=null
 return {blocks,values}
}
function restore({result,blocks,values}){
 if(!blocks)return result
 let base=0
 for(let j=0;j<blocks.length;j+=4){
  const k=blocks[j],target=owner(result,k,blocks[j+1]),field=fields[k]
  const start=base,n=blocks[j+2],w=blocks[j+3]
  base+=n*w
  Object.defineProperty(target,field,{enumerable:true,configurable:true,get(){
   const a=new Array(n)
   let pos=start
   for(let i=0;i<n;i++){
    const row=a[i]=new Array(w)
    for(let t=0;t<w;t++)row[t]=values[pos++]
   }
   Object.defineProperty(this,field,{enumerable:true,configurable:true,writable:true,value:a})
   return a
  }})
 }
 return result
}
const api={pack,restore}
if(typeof module==='object')module.exports=api
else globalThis.GFEMTransfer=api
})()

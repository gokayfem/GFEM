'use strict'
// Media defers a redraw while the previous GPU frame is in flight, which can
// outlast two animation frames on software renderers. Wait until no redraw
// was deferred for two consecutive frames.
module.exports=page=>page.evaluate(async()=>{
 const gl=WebGL2RenderingContext.prototype,wait=gl.clientWaitSync
 let deferred=false
 gl.clientWaitSync=function(...args){
  const status=wait.apply(this,args)
  if(status===this.TIMEOUT_EXPIRED)deferred=true
  return status
 }
 try{
  const limit=performance.now()+60000
  for(let idle=0;idle<2&&performance.now()<limit;){
   deferred=false
   await new Promise(requestAnimationFrame)
   idle=deferred?0:idle+1
  }
 }finally{gl.clientWaitSync=wait}
})

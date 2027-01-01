// Read-only FFF preview. No printer communication or macro evaluation.
;(()=>{
'use strict'
function read(text){
 if(typeof text!=='string')throw TypeError('Expected G-code text.')
 if(text.length>16*1024*1024)throw RangeError('G-code exceeds the preview size limit.')
 const layers=[],warnings=[],seen=new Set()
 const pos={X:0,Y:0,Z:0,E:0},offset={X:0,Y:0,Z:0,E:0}
 let relative=false,relativeE=null,scale=1,feed=0,seconds=0,filament=0,retracted=0
 let pending=[],count=0,line=0
 function warn(message){
  if(seen.has(message)||seen.size>=16)return
  seen.add(message)
  warnings.push(line?'Line '+line+' — '+message:message)
 }
 function layerAt(z){
  let layer=layers.at(-1)
  if(!layer||Math.abs(layer.z-z)>1e-6){
   if(layers.length>=10000)throw RangeError('G-code layer limit exceeded.')
   layer={z,segments:[],travel:[]}
   layers.push(layer)
  }
  for(const move of pending)layer.travel.push(move)
  pending=[]
  return layer
 }
 // Iterate lines without allocating an array for an entire file.
 for(const [raw] of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)){
  if(!raw)break
  if(++line>500000)throw RangeError('G-code line limit exceeded.')
  if(raw.length>4096){warn('Oversized line skipped.');continue}
  const code=raw.split(';',1)[0].replace(/\([^()]*\)/g,' ').trim().toUpperCase()
   .replace(/^N\d+\s*/,'').replace(/\*\d+$/,'').trim()
  if(!code)continue
  const head=/^([GM])0*(\d+)(?![\d.])/.exec(code)
  if(!head){warn('Unrecognized instruction skipped.');continue}
  const cmd=head[1]+head[2]
  if(!['G0','G1','G20','G21','G90','G91','G92','M82','M83'].includes(cmd)){
   warn('Unsupported '+cmd.slice(0,12)+' skipped. Preview and estimates may be incomplete.')
   continue
  }
  const args={},word=/\s*([XYZEF])\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))/y
  let i=head[0].length
  while(i<code.length){
   word.lastIndex=i
   const match=word.exec(code)
   if(!match||match[1] in args||Math.abs(Number(match[2])*scale)>1e9)break
   args[match[1]]=Number(match[2])*scale
   i=word.lastIndex
  }
  if(i!==code.length||('F' in args&&(args.F<1e-6||cmd==='G92'))||
     (!['G0','G1','G92'].includes(cmd)&&Object.keys(args).length)){
   warn('Invalid parameters skipped.')
   continue
  }
  if(cmd==='G20'||cmd==='G21'){scale=cmd==='G20'?25.4:1;continue}
  if(cmd==='G90'||cmd==='G91'){relative=cmd==='G91';continue}
  if(cmd==='M82'||cmd==='M83'){relativeE=cmd==='M83';continue}
  if(cmd==='G92'){
   // Relabel coordinates without moving the physical nozzle or feeding plastic.
   for(const axis in args)offset[axis]=pos[axis]-args[axis]
   continue
  }
  const {X:x,Y:y,Z:z,E:e}=pos
  feed=args.F??feed
  for(const axis of ['X','Y','Z','E']){
   if(!(axis in args))continue
   const incremental=axis==='E'?(relativeE??relative):relative
   pos[axis]=(incremental?pos[axis]:offset[axis])+args[axis]
  }
  const de=pos.E-e,distance=Math.hypot(pos.X-x,pos.Y-y,pos.Z-z)||Math.abs(de)
  if(feed)seconds+=60*distance/feed
  else if(distance)warn('Moves without a feed rate excluded from time estimate.')
  const deposited=Math.max(0,de-retracted)
  retracted=Math.max(0,retracted-de)
  filament+=deposited
  if(x===pos.X&&y===pos.Y)continue
  if(++count>200000)throw RangeError('G-code segment limit exceeded.')
  const move=[[x,y],[pos.X,pos.Y]]
  // Delay travels so Z hops and startup positioning do not create extra layers.
  if(deposited>1e-9)layerAt(pos.Z).segments.push(move)
  else pending.push(move)
 }
 if(pending.length)layerAt(layers.at(-1)?.z??pos.Z)
 if(!count)warn('No linear XY moves found.')
 return {layers,metres:filament/1000,seconds,warnings}
}
globalThis.PrintGCode={read}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintGCode
})()

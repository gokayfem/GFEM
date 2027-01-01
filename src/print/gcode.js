// Read-only FFF preview. No printer communication or macro evaluation.
;(()=>{
'use strict'
// Routine setup, heater, fan and status commands that do not move the nozzle.
const passive=new Set([0,1,17,18,73,75,77,80,81,84,85,104,105,106,107,108,109,110,115,117,118,140,141,142,149,155,
 190,191,201,203,204,205,220,221,300,302,400,420,486,500,501,569,572,593,862,900,907,913,914,975,981,1002].map(n=>'M'+n))
const supported=new Set(['G0','G1','G2','G3','G17','G18','G19','G20','G21','G90','G91','G92','M82','M83'])
const moves=new Set(['G0','G1','G2','G3','G92'])
const maxWarnings=16,maxArcSegments=128

// Returns the arc centre, radius and signed sweep, or null for an unusable arc.
function arc(x,y,ex,ey,args,clockwise){
 const dx=ex-x,dy=ey-y,chord=Math.hypot(dx,dy)
 let ox,oy,radius
 if('R' in args){
  radius=Math.abs(args.R)
  if(!radius||'I' in args||'J' in args||chord<1e-6||chord>2*radius*1.001+1e-3)return null
  radius=Math.max(radius,chord/2)
  // Positive R selects the minor arc and negative R the major arc.
  const h=Math.sqrt(Math.max(0,radius*radius-chord*chord/4))/chord*(clockwise?-1:1)*(args.R<0?-1:1)
  ox=dx/2-dy*h
  oy=dy/2+dx*h
 }else{
  ox=args.I??0
  oy=args.J??0
  radius=Math.hypot(ox,oy)
  if(radius<1e-6)return null
 }
 const endRadius=Math.hypot(dx-ox,dy-oy)
 // Slicers round centres, so tolerate a small radius mismatch.
 if(Math.abs(endRadius-radius)>.05+.05*radius)return null
 const start=Math.atan2(-oy,-ox)
 let sweep=Math.atan2(dy-oy,dx-ox)-start
 if(clockwise&&sweep>=0)sweep-=2*Math.PI
 if(!clockwise&&sweep<=0)sweep+=2*Math.PI
 if(chord<1e-6)sweep=clockwise?-2*Math.PI:2*Math.PI
 const step=Math.min(Math.PI/16,radius>.01?2*Math.acos(1-.01/radius):Math.PI/16)
 const segments=Math.max(1,Math.min(maxArcSegments,Math.ceil(Math.abs(sweep)/step)))
 return {cx:x+ox,cy:y+oy,radius,endRadius,start,sweep,segments,length:Math.abs(sweep)*(radius+endRadius)/2}
}

function read(text){
 if(typeof text!=='string')throw TypeError('Expected G-code text.')
 if(text.length>16*1024*1024)throw RangeError('G-code exceeds the preview size limit.')
 const layers=[],warnings=[],seen=new Set(),motion=[],other=[]
 const pos={X:0,Y:0,Z:0,E:0},offset={X:0,Y:0,Z:0,E:0}
 let relative=false,relativeE=null,scale=1,feed=0,seconds=0,filament=0,retracted=0,plane='G17'
 let pending=[],count=0,line=0
 function warn(message,urgent=true){
  if(seen.has(message))return
  seen.add(message)
  const list=urgent?motion:other
  if(list.length<maxWarnings)list.push(line?'Line '+line+' — '+message:message)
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
 function target(axis,value){
  const incremental=axis==='E'?(relativeE??relative):relative
  return (incremental?pos[axis]:offset[axis])+value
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
  if(!head){
   const sub=/^M0*(\d+)\.\d/.exec(code)
   if(!sub||!passive.has('M'+sub[1]))warn('Unrecognized instruction skipped.',/^[XYZE]\s*[+\-.\d]/.test(code))
   continue
  }
  const cmd=head[1]+head[2]
  if(!supported.has(cmd)){
   if(!passive.has(cmd))warn('Unsupported '+cmd.slice(0,12)+' skipped. Preview and estimates may be incomplete.',head[1]==='G')
   continue
  }
  const isArc=cmd==='G2'||cmd==='G3'
  const args={},word=/\s*([XYZEFIJR])\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))/y
  let i=head[0].length
  while(i<code.length){
   word.lastIndex=i
   const match=word.exec(code)
   if(!match||match[1] in args||Math.abs(Number(match[2])*scale)>1e9||(!isArc&&'IJR'.includes(match[1])))break
   args[match[1]]=Number(match[2])*scale
   i=word.lastIndex
  }
  const invalid=i!==code.length||('F' in args&&(args.F<1e-6||cmd==='G92'))||
     (!moves.has(cmd)&&Object.keys(args).length)
  if(isArc){
   let curve=null
   if(invalid){
    // Recover the endpoint so later moves and absolute extrusion stay aligned.
    for(const key in args)delete args[key]
    for(const [,axis,value] of code.slice(head[0].length).matchAll(/([XYZEF])\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))/g))
     if(!(axis in args)&&Math.abs(Number(value)*scale)<=1e9)args[axis]=Number(value)*scale
    if(args.F<1e-6)delete args.F
   }else if(plane==='G17'){
    curve=arc(pos.X,pos.Y,'X' in args?target('X',args.X):pos.X,'Y' in args?target('Y',args.Y):pos.Y,args,cmd==='G2')
   }
   if(!curve)warn('Invalid or unsupported '+cmd+' arc skipped. Only its endpoint was applied.')
   move(args,curve,!curve)
   continue
  }
  if(invalid){
   warn('Invalid parameters skipped.')
   continue
  }
  if(cmd==='G17'||cmd==='G18'||cmd==='G19'){plane=cmd;continue}
  if(cmd==='G20'||cmd==='G21'){scale=cmd==='G20'?25.4:1;continue}
  if(cmd==='G90'||cmd==='G91'){relative=cmd==='G91';continue}
  if(cmd==='M82'||cmd==='M83'){relativeE=cmd==='M83';continue}
  if(cmd==='G92'){
   // Relabel coordinates without moving the physical nozzle or feeding plastic.
   if(!Object.keys(args).length)for(const axis in pos)args[axis]=0
   for(const axis in args)offset[axis]=pos[axis]-args[axis]
   continue
  }
  move(args,null,false)
 }
 function move(args,curve,hidden){
  const {X:x,Y:y,Z:z,E:e}=pos
  feed=args.F??feed
  for(const axis of ['X','Y','Z','E'])if(axis in args)pos[axis]=target(axis,args[axis])
  const de=pos.E-e
  const distance=(curve?Math.hypot(curve.length,pos.Z-z):Math.hypot(pos.X-x,pos.Y-y,pos.Z-z))||Math.abs(de)
  if(feed)seconds+=60*distance/feed
  else if(distance)warn('Moves without a feed rate excluded from time estimate.')
  const deposited=Math.max(0,de-retracted)
  retracted=Math.max(0,retracted-de)
  filament+=deposited
  if(hidden||(!curve&&x===pos.X&&y===pos.Y))return
  const n=curve?curve.segments:1
  if((count+=n)>200000)throw RangeError('G-code segment limit exceeded.')
  // Delay travels so Z hops and startup positioning do not create extra layers.
  const list=deposited>1e-9?layerAt(pos.Z).segments:pending
  let from=[x,y]
  for(let k=1;k<=n;k++){
   let to=[pos.X,pos.Y]
   if(k<n){
    const t=k/n,angle=curve.start+curve.sweep*t,r=curve.radius+(curve.endRadius-curve.radius)*t
    to=[curve.cx+r*Math.cos(angle),curve.cy+r*Math.sin(angle)]
   }
   list.push([from,to])
   from=to
  }
 }
 if(pending.length)layerAt(layers.at(-1)?.z??pos.Z)
 if(!count)warn('No XY moves found.')
 // Skipped motion comes first. The last slot reports how many warnings were dropped.
 const all=[...motion,...other]
 if(seen.size>maxWarnings)warnings.push(...all.slice(0,maxWarnings-1),(seen.size-maxWarnings+1)+' more warnings suppressed.')
 else warnings.push(...all)
 return {layers,metres:filament/1000,seconds,warnings}
}
globalThis.PrintGCode={read}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintGCode
})()

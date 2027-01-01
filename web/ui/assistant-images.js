// Keep unsent reference images in the dock, separate from project and tool data.
;(()=>{
'use strict'
async function encode(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)
  throw Error('Use PNG, JPEG or WebP references up to 16 MB each.')
 const bitmap=await createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  return jpeg(canvas)
 }finally{bitmap.close()}
}
function jpeg(canvas){
 for(const quality of [.92,.78,.6]){
  const data=canvas.toDataURL('image/jpeg',quality).split(',')[1]
  if(data&&data.length<=2*1024*1024)return {type:'image',mimeType:'image/jpeg',data}
 }
 throw Error('Crop or reduce this image before attaching it.')
}
async function contactSheet(){
 const views=GFEMGeometryStudio.captureViews()
 const canvas=document.createElement('canvas')
 canvas.width=1600;canvas.height=1280
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#213a51'
 ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.fillStyle='#fff'
 ctx.font='600 26px sans-serif'
 for(const [i,label] of ['Front','Right','Top','Iso'].entries()){
  const image=new Image()
  image.src=views[i]
  await image.decode()
  const x=i%2*800,y=Math.floor(i/2)*640
  const scale=Math.min(796/image.naturalWidth,592/image.naturalHeight)
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale
  ctx.fillText(label,x+16,y+32)
  ctx.drawImage(image,x+400-w/2,y+340-h/2,w,h)
 }
 return jpeg(canvas)
}
globalThis.createGFEMReferences=function(ui,note){
 const images=[]
 let busy=false,generation=0
 function display(container,items,editable){
  container.replaceChildren()
  items.forEach((image,i)=>{
   const thumbnail=document.createElement('img')
   thumbnail.src='data:image/jpeg;base64,'+image.data
   thumbnail.alt='Reference '+(i+1)
   if(!editable){container.append(thumbnail);return}
   const remove=document.createElement('button')
   remove.type='button'
   remove.title='Remove reference '+(i+1)
   remove.setAttribute('aria-label',remove.title)
   remove.append(thumbnail,'×')
   remove.onclick=()=>{images.splice(i,1);refresh()}
   container.append(remove)
  })
 }
 function refresh(){
  display(ui.references,images,true)
  ui.critique.disabled=ui.attach.disabled=busy||images.length>=3
  ui.imageHint.hidden=!busy&&!images.length
  ui.imageHint.textContent=busy?'Preparing image…':'Send shares these images with your OMP provider.'
 }
 function add(files){return prepare(files.map(file=>()=>encode(file)))}
 async function prepare(tasks){
  if(!tasks.length||busy)return
  if(tasks.length+images.length>3){note('Attach up to three reference views per message.');return}
  const id=generation
  busy=true;refresh()
  try{
   const batch=[]
   for(const task of tasks)batch.push(await task())
   if(id!==generation)return
   images.push(...batch)
   return true
  }catch(e){if(id===generation)note('Could not attach reference. '+e.message)}
  finally{busy=false;refresh()}
 }
 ui.critique.onclick=async()=>{
  if(!await prepare([contactSheet]))return
  if(!ui.composer.value.trim()){
   ui.composer.value='Critique the geometry in these four views. Identify visible issues and suggest specific refinements.'+
    (ui.mode.value==='review'?' If appropriate, stage a refined preview for my review.':'')
  }
  ui.composer.focus()
 }
 ui.attach.onclick=()=>ui.files.click()
 ui.files.onchange=()=>{const files=[...ui.files.files];ui.files.value='';add(files)}
 ui.composer.onpaste=e=>{
  const files=[...e.clipboardData.files]
  if(files.length){e.preventDefault();add(files)}
 }
 ui.root.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}
 ui.root.ondrop=e=>{
  if(!e.dataTransfer.types.includes('Files'))return
  e.preventDefault();e.stopPropagation();add([...e.dataTransfer.files])
 }
 function clear(){generation++;images.length=0;refresh()}
 function restore(items){
  if(busy||images.length+items.length>3)return false
  images.unshift(...items);refresh()
  return true
 }
 return {clear,restore,get busy(){return busy},get count(){return images.length},take(parent){
  const items=images.slice()
  if(items.length){
   const strip=document.createElement('div')
   strip.className='agent-images'
   display(strip,items,false)
   parent.prepend(strip)
   clear()
  }
  return items
 }}
}
})()

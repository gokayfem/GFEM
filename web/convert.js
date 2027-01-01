;(()=>{
 const Q=GFEMQuantity
 const dialog=document.createElement('dialog')
 dialog.id='unitConverter'
 dialog.setAttribute('aria-labelledby','ucHeading')
 dialog.innerHTML=`
 <header id="ucHeading">Unit converter</header>
 <div class="ucBody">
  <label>Quantity<select id="ucKind"></select></label>
  <div class="ucFields">
   <label>Value<input id="ucValue" value="1" autofocus autocomplete="off" spellcheck="false" aria-describedby="ucHint ucError"></label>
   <label>From<select id="ucFrom"></select></label>
   <button id="ucSwap" title="Exchange source and target units">⇄ Swap</button>
   <label>Result<input id="ucResult" readonly></label>
   <label>To<select id="ucTo"></select></label>
   <button id="ucCopy">Copy value</button>
  </div>
  <div id="ucHint"></div>
  <div id="ucError" role="alert"></div>
  <div id="ucStatus" role="status"></div>
  <table>
   <thead><tr><th scope="col">Target unit</th><th scope="col">Equivalent value</th></tr></thead>
   <tbody></tbody>
  </table>
 </div>`
 const get=id=>dialog.querySelector('#uc'+id)
 const kind=get('Kind'),value=get('Value'),from=get('From'),to=get('To')
 const swap=get('Swap'),result=get('Result'),copy=get('Copy'),status=get('Status'),error=get('Error')
 const body=dialog.querySelector('tbody')
 for(const [key,family] of Object.entries(Q.families))kind.add(new Option(family.label,key))
 let source
 function update(){
  status.textContent=error.textContent=result.value=''
  source=null
  try{
   source=Q.read(value.value,kind.value,from.value)
   result.value=Q.convert(source.value,kind.value,source.unit,to.value)
  }catch(e){error.textContent=e.message}
  value.setAttribute('aria-invalid',String(!source))
  swap.disabled=copy.disabled=!result.value
  for(const row of body.rows){
   const unit=row.dataset.unit,cell=row.cells[1]
   row.querySelector('button').setAttribute('aria-pressed',String(unit===to.value))
   cell.textContent='—'
   cell.removeAttribute('title')
   if(source){
    try{
     const equivalent=Q.convert(source.value,kind.value,source.unit,unit)
     cell.title=String(equivalent)
     const short=Number(equivalent.toPrecision(12))
     cell.textContent=Number.isFinite(short)?short:equivalent
    }
    catch(e){cell.title=e.message}
   }
  }
  if(result.value)status.textContent=source.value+' '+source.unit+' = '+result.value+' '+to.value
 }
 function populate(){
  const units=Q.families[kind.value].units
  get('Hint').textContent='A case-sensitive suffix such as 1 '+(kind.value==='length'?'in':units[1])+' overrides the From unit.'
  from.replaceChildren()
  to.replaceChildren()
  body.replaceChildren()
  for(const unit of units){
   from.add(new Option(unit,unit))
   to.add(new Option(unit,unit))
   const row=body.insertRow()
   row.dataset.unit=unit
   const button=document.createElement('button')
   button.textContent=unit
   button.setAttribute('aria-label','Convert to '+unit)
   row.insertCell().append(button)
   row.insertCell()
   row.onclick=()=>{to.value=unit;update()}
  }
  to.selectedIndex=1
  update()
 }
 kind.onchange=populate
 value.oninput=from.onchange=to.onchange=update
 swap.onclick=()=>{
  from.value=to.value
  to.value=source.unit
  value.value=result.value
  update()
 }
 copy.onclick=async()=>{
  const text=result.value
  result.focus()
  result.select()
  try{
   await navigator.clipboard.writeText(text)
   if(result.value===text)status.textContent='Copied '+text
  }catch{
   if(result.value===text)status.textContent='Value selected. Use your device’s Copy command.'
  }
 }
 populate()
 document.getElementById('unitConvert').onclick=()=>GFEMPages.open(dialog,'Unit converter')
})()

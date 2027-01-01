// Session history stays outside project files and undo snapshots.
function projectLog(){
 const toggle=document.createElement('button')
 toggle.id='pjmessages'
 toggle.type='button'
 toggle.textContent='Messages'
 toggle.setAttribute('aria-controls','pjlog')
 toggle.setAttribute('aria-expanded','false')
 document.getElementById('pjfoot').append(toggle)

 const dock=document.createElement('section')
 dock.id='pjlog'
 dock.hidden=true
 dock.setAttribute('aria-label','Project messages')
 dock.innerHTML=`
  <div class="pjlogbar">
   <strong>Messages</strong><span title="Last 200 messages this session">0</span>
   <button type="button" disabled>Clear</button>
   <button type="button" aria-label="Close messages" title="Close messages (Esc)">×</button>
  </div>
  <div class="pjlogscroll" tabindex="0" role="region" aria-label="Message history">
   <table aria-label="Project messages">
    <thead><tr><th>Time</th><th>Study</th><th>Severity</th><th>Message</th></tr></thead>
    <tbody></tbody>
   </table>
   <div class="pjinfo">No messages this session.</div>
  </div>`
 document.getElementById('pjscene').append(dock)
 const [clear,close]=dock.querySelectorAll('button')
 const rows=dock.querySelector('tbody'),scroll=dock.querySelector('.pjlogscroll')
 const count=dock.querySelector('span'),empty=dock.querySelector('.pjinfo')
 function update(){
  count.textContent=rows.rows.length
  empty.hidden=!!rows.rows.length
  clear.disabled=!rows.rows.length
 }
 function show(open){
  dock.hidden=!open
  toggle.setAttribute('aria-expanded',String(open))
  if(open){
   scroll.scrollTop=scroll.scrollHeight
   scroll.focus()
  }else toggle.focus()
 }
 toggle.onclick=()=>show(dock.hidden)
 close.onclick=()=>show(false)
 dock.onkeydown=e=>{
  if(e.key==='Escape'){e.stopPropagation();show(false)}
 }
 clear.onclick=()=>{rows.replaceChildren();update();scroll.focus()}
 function record(message,error,context){
  const follow=!dock.hidden && scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<=2
  const row=rows.insertRow()
  if(error)row.className='pjlogerror'
  for(const value of [new Date().toTimeString().slice(0,8),context||'Project',error?'Error':'Info',message])
   row.insertCell().textContent=value
  if(rows.rows.length>200)rows.deleteRow(0)
  update()
  if(follow)scroll.scrollTop=scroll.scrollHeight
 }
 return {record}
}

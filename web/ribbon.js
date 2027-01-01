(()=>{
 const groups=[
  ['Case',[['open','Open','Open a JSON case'],['save','Save','Download JSON case (Ctrl+S)'],['undo','Undo','Undo the last edit (Ctrl+Z)']]],
  ['Model',[['geo','Geometry'],['mat','Material'],['mesh','Mesh']]],
  ['Conditions',[['bc','Support'],['force','Loads'],['plus','Add load']]],
  ['Analysis',[['solve','Solve','Recompute and show results'],['refine','Compare','Compare mesh resolutions']]],
  ['Results',[['stress','Stress'],['def','Deformation'],['probe','Probe'],['reactions','Balance']]],
  ['Export',[['vtk','VTU','Export raw results for ParaView'],['native','Native','Export GFEM1 input'],['image','Image','Export current plot as PNG']]]
 ]
 const ex='<div class="group cases"><label for="example">Example case</label><select aria-label="Load a preset" id=example><optgroup label="Mechanical parts"><option value=8>Link · driven pin</option><option value=9>Shaft · torsion</option><option value=10>Flange · bending</option><option value=7>Link · bearing force</option><option value=11>Link · bushing</option><option value=6>Link · uniform pull</option></optgroup><optgroup label="Bar studies"><option value=0>Curved face pressure</option><option value=1>Axial tension</option><option value=2>Eccentric load</option><option value=3>Thermal restraint</option><option value=4>Missing restraints</option></optgroup><option value=5 disabled>Custom case</option></select></div>'
 document.getElementById('ribbon').innerHTML=ex+groups.map(([name,items])=>'<div class=group><div>'+items.map(([id,note,title])=>'<button '+(['mat','bc','force','geo','mesh','def','stress'].includes(id)?'data-tab='+id:'id='+id)+' title="'+(title||note)+'">'+icon(id,27)+note+'</button>').join('')+'</div><span>'+name+'</span></div>').join('')
 document.getElementById('tools').innerHTML=[['rotate','Orbit'],['pan','Pan'],['probe','Probe element'],null,['fit','Zoom to fit (F)'],['zoomin','Zoom in'],['zoomout','Zoom out'],['iso','Reset orientation (I)'],null,['edges','Feature edges'],['mesh','Element edges (M)'],['extrema','Minimum and maximum markers']].map(x=>x?'<button id="v_'+x[0]+'" aria-label="'+x[1]+'" title="'+x[1]+'">'+icon(x[0],18)+'</button>':'<i></i>').join('')
 document.getElementById('filter').insertAdjacentHTML('afterbegin',icon('search',15))
})()

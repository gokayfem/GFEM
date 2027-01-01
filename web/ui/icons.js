// Local 24-unit drawings. No shared SVG IDs, fonts or external resources.
const icon = (() => {
  const ink='#254967', blue='#247ac1', sky='#87c4e9', ice='#d5efff',
        red='#d8462c', green='#169460', amber='#ffbc38', paper='#fff'
  const P=(d,f='none',s=ink,w=1.35)=>`<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
  const C=(x,y,r,f='none',s=ink,w=1.35)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
  const G=(t,body)=>`<g transform="${t}">${body}</g>`
  const mark=(d,f)=>P(d,f,'none')
  const cube=P('M2 7 12 2 22 7 12 12Z',ice)+P('M2 7 12 12V22L2 17Z',sky)+P('M12 12 22 7V17L12 22Z',blue)
  const grid=cube+P('M7 4.5 17 9.5V19.5M17 4.5 7 9.5V19.5M2 12 12 17 22 12', 'none',ink,1.15)
  const slab=P('M2 16 7 12H22L17 16Z',ice)+P('M2 16H17V21H2Z',sky)+P('M17 16 22 12V17L17 21Z',blue)
  const page=P('M4 2H15L20 7V22H4Z',paper)+P('M15 2V7H20Z',sky)
  const disc=P('M3 3H17L21 7V21H3Z',blue)+P('M7 3H16V9H7Z',ice)+mark('M12 4H15V8H12Z',ink)+P('M7 21V13H17V21Z',paper)+P('M10 16H14','none',sky,1.3)
  // Filled heads keep a recognizable silhouette at tree-row sizes.
  const down=(x,y,h,f=red)=>G(`translate(${x} ${y})`,mark(`M-1.15 0H1.15V${h-4}H3L0 ${h} -3 ${h-4}H-1.15Z`,f))
  const right=(x,y,h,f=red)=>G(`translate(${x} ${y}) rotate(-90)`,down(0,0,h,f))
  const lens=P('M14 14 21 21','none',ink,3.7)+C(9.5,9.5,7,ice)+P('M5 8Q6 5 9 5','none',paper,1.5)
  const plus=mark('M10.6 4H13.4V10.6H20V13.4H13.4V20H10.6V13.4H4V10.6H10.6Z',blue)
  const palette=['#205cba','#25b9db','#66ce69','#ffd342','#ed5732']
  // A swept stress contour on a brick. Explicit strips avoid gradient seams
  // and fragment references when hundreds of these drawings share a page.
  const field=palette.map((f,i)=>mark(`M${2+3*i} 10l5-5h3.1l-5 5v9h-3.1Z`,f)).join('')+
    mark('M2 10 7 5H22L17 10Z','#ffffff55')+P('M17 10 22 5V14L17 19Z','#bd352b')+
    P('M2 19V10L7 5H22M2 10H17M2 19H17')
  const arrowOut=P('M11 15H17V12L23 17 17 22V19H11Z',green,paper,1.2)
  const art={
    project:P('M2 5H10L12 7H21V20H2Z',ice)+P('M2 10H21V20H2Z',sky)+G('translate(11 10) scale(.54)',cube),
    open:P('M2 4H9L11 6H20V19H2Z','#fff0c6','#87622e')+P('M2 20 6 10H23L19 20Z','#ffcf68','#87622e')+P('M7 12H20','none','#fff5db',1.6),
    save:disc,
    undo:P('M22 19Q20 7 8 7V3L1.5 10 8 16V12Q16 11 22 19Z',sky,ink),
    geo:cube,
    mat:P('M2 16 12 11 22 16 12 22Z',blue)+P('M2 11 12 6 22 11 12 17Z',ice)+P('M2 7 12 2 22 7 12 12Z',amber,'#885b23'),
    mesh:grid,
    bc:P('M8 6H22V17H8Z',sky)+mark('M9 7H21V10H9Z',ice)+P('M8 3V21','none',blue,2.5)+P('M7 4 2 9M7 10 2 15M7 16 2 21','none',ink,1.8),
    force:slab+G('translate(11 1) scale(1.55 1.04)',down(0,0,13)),
    pressure:slab+[5,12,19].map(x=>down(x,2,12)).join(''),
    couple:C(12,12,4,sky)+P('M3.5 13A8.6 8.6 0 0 1 19 7M20.5 11A8.6 8.6 0 0 1 5 17','none',red,2.3)+mark('M15 7 21 9 20 2ZM9 17 3 15 4 22Z',red),
    remote:G('translate(0 7) scale(.72)',slab)+P('M3 17 19 11 12 17','none',ink,1.15)+C(19,11,1.7,amber)+down(19,1,9),
    traction:slab+right(3,4,15)+right(7,10,15),
    gravity:G('translate(0 0) scale(.65)',cube)+down(19,3,18)+P('M3 21H15','none',ink,2),
    temp:P('M8 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z',ice)+C(11,18,2.6,red,'none')+P('M11 8V18','none',red,2.2)+P('M17 4H21M17 8H19M17 12H21'),
    study:page+P('M7 17 10 11 13 15 17 9','none',blue,1.9)+P('M7 19H17'),
    solve:P('M5 3 21 12 5 21Z',green,'#105c41',1.5)+mark('M7 6 17 12 7 12Z','#65cd8a'),
    refine:G('translate(-.5 .2) scale(.86)',grid)+C(18,18,5.7,green,paper,1)+P('M15 18H21M18 15V21','none',paper,1.65),
    results:P('M3 3V21H22','none',ink,1.8)+P('M6 18V13H9V18Z',sky)+P('M12 18V9H15V18Z','#5dbe93')+P('M18 18V4H21V18Z',amber),
    def:P('M2 5H21V11H2Z',ice,ink,1.1)+
      mark('M2 7H7V14H2Z',palette[0])+mark('M7 7 12 8 11 15 7 14Z',palette[1])+
      mark('M12 8 16 10 14 16 11 15Z',palette[2])+mark('M16 10 19 12 16 18 14 16Z',palette[3])+
      mark('M19 12 22 15 18 20 16 18Z',palette[4])+P('M2 7H7L12 8 16 10 19 12 22 15 18 20 14 16 11 15 7 14H2Z'),
    stress:field,
    probe:C(9,15,6,ice)+P('M1 15H6M9 18V23M12 15H17M9 7V12')+P('M10 14 12 9 20 1 23 4 15 12Z',blue)+C(9,15,1.8,red,'none'),
    reactions:slab+G('translate(11 15) rotate(180) scale(1.4 1)',down(0,0,13,green)),
    vtk:page+G('translate(4 7) scale(.51)',grid)+arrowOut,
    native:page+P('M9 9 6.5 12 9 15M13 9 15.5 12 13 15','none',blue,1.7)+arrowOut,
    image:P('M2 7H7L9 4H15L17 7H22V20H2Z',sky)+C(12,13,4.6,paper)+C(12,13,2.5,blue,'none')+C(19,10,1,ink,'none'),
    fit:G('translate(5 5) scale(.58)',cube)+P('M3 8V3H8M16 3H21V8M21 16V21H16M8 21H3V16','none',ink,1.8),
    iso:G('translate(3 -1) scale(.8)',cube)+P('M4 12V19','none',blue,1.8)+P('M4 19 10 22','none',red,1.8)+P('M4 19 1 21','none',green,1.8),
    zoomin:lens+P('M6 9.5H13M9.5 6V13','none',blue,1.8),
    zoomout:lens+P('M6 9.5H13','none',blue,1.8),
    pan:mark('M12 1 16 6H13V11H18V8L23 12 18 16V13H13V18H16L12 23 8 18H11V13H6V16L1 12 6 8V11H11V6H8Z',ink)+C(12,12,2,sky),
    rotate:G('translate(5.4 2) scale(.55)',cube)+P('M4 12C-2 17 11 22 20 16Q23 14 21 12','none',blue,2)+mark('M2 10 8 11 4 16Z',blue),
    select:P('M4 2 20 14 13 14 17 21 13 23 9 16 4 20Z',ice,ink,1.6),
    extrema:P('M2 17 8 6 16 18 22 8','none',ink,1.8)+C(8,6,3.1,red,'#87352a')+C(16,18,3.1,blue,ink),
    edges:P('M2 7 12 2 22 7V17L12 22 2 17Z',ice)+P('M2 17 12 12 22 17M12 2V12','none',sky,1.3)+P('M2 7 12 12 22 7M12 12V22','none',blue,1.9),
    table:P('M2 4H22V20H2Z',paper)+P('M2 4H22V9H2Z',sky)+P('M2 14.5H22M9 9V20M16 9V20'),
    info:C(12,12,9.5,ice)+P('M12 11V17','none',blue,2.5)+C(12,7,1.45,blue,'none'),
    search:lens,
    plus
  }
  return (name,size=18)=>{
    const d=Number.isFinite(size)&&size>0?size:18
    const drawing=Object.prototype.hasOwnProperty.call(art,name)?art[name]:art.info
    return `<svg class="ico" xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}" viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">${drawing}</svg>`
  }
})()

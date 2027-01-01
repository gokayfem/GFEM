;(function () {
  'use strict'

  function element(parent, tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    parent.append(node)
    return node
  }

  function geometryEditor(parent, recipe, onChange, readOnly=false) {
    const {kind, shapes, sections} = recipe
    const expanded = new WeakMap()
    const xyz = ['X','Y','Z']

    function button(host, text, action, disabled = false, title = text) {
      const b = element(host, 'button', '', text)
      b.type = 'button'
      b.disabled = readOnly || disabled
      b.title = title
      b.setAttribute('aria-label', title)
      b.onclick = () => {
        action()
        render()
        onChange()
      }
    }

    function group(host, object, title, open, fill) {
      const details = element(host, 'details')
      const summary = element(details, 'summary', '', title)
      details.open = expanded.get(object) ?? open
      // Large lofts can contain thousands of coordinates.
      let built = false
      function toggle() {
        expanded.set(object, details.open)
        if (details.open && !built) {
          built = true
          fill(element(details, 'div', 'ge-stack'), summary)
        }
      }
      details.ontoggle = toggle
      toggle()
    }

    function number(host, object, key, title, fallback, limits, changed) {
      const input = element(host, 'input')
      input.type = 'number'
      input.step = 'any'
      input.required = true
      input.readOnly = readOnly
      if (limits) Object.assign(input, limits)
      input.value = object[key] ?? fallback ?? ''
      input.setAttribute('aria-label', title)
      input.oninput = () => {
        object[key] = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null
        if (changed) changed()
        onChange()
      }
    }

    function field(host, object, key, title, fallback, limits, changed) {
      number(element(host, 'label', 'ge-field', title), object, key, title, fallback, limits, changed)
    }

    function choice(host, title, options, value, change) {
      const select = element(element(host, 'label', 'ge-field', title), 'select')
      for (const [key,label] of Object.entries(options)) element(select, 'option', '', label).value = key
      select.value = value
      select.disabled = readOnly
      if (change) select.onchange = () => { change(select.value); onChange() }
      return select
    }

    function vector(host, object, key, title) {
      const values = object[key] ?? [0,0,0]
      const row = element(host, 'div', 'ge-vector')
      element(row, 'span', '', title)
      xyz.forEach((axis,i) => {
        const label = element(row, 'label', '', axis)
        number(label, values, i, title+' '+axis, null, null, () => { object[key] = values })
      })
    }

    function points(host, title, list, axes, open, mode) {
      const mesh = mode === 'vertices' || mode === 'triangles'
      const path = mode === 'path'
      const loft = mode === 'loft'
      const targets = loft ? sections.map(s => s.profile) : [list]
      const closed = a => !path && !mesh && a[0].every((x,j) => x === a[a.length-1][j])
      const count = a => a.length - Number(closed(a))
      group(host, list, title+' ('+count(list)+')', open, body => {
        if (loft) element(body, 'small', '', 'Adding or removing a point changes every section.')
        const columns = () => {
          const row = element(body, 'div', 'ge-coords')
          row.style.gridTemplateColumns = '24px repeat('+axes.length+',minmax(0,1fr))'+(mesh ? '' : ' 24px')
          return row
        }
        const header = columns()
        for (const axis of ['#',...axes]) element(header, 'span', '', axis)
        const repeated = closed(list)
        for (let i=0; i<count(list); i++) {
          const row = columns()
          const index = mesh ? i : i+1
          element(row, 'span', '', index)
          axes.forEach((axis,j) => number(row, list[i], j, title+' '+index+' '+axis, null,
            mode === 'triangles' ? {step:1,min:0,max:recipe.vertices.length-1} : null,
            () => { if (repeated && !i) list[list.length-1][j] = list[0][j] }))
          if (!mesh) button(row, '×', () => {
            for (const a of targets) {
              const repeat = closed(a)
              a.splice(i,1)
              if (repeat && !i) a[a.length-1] = a[0].slice()
            }
          }, count(list) <= (path ? 2 : 3), 'Remove point '+index)
        }
        if (!mesh) button(body, '+ Add point', () => {
          for (const a of targets) {
            const n = count(a)
            const next = a[n-1].map((v,j) => path ? 2*v-a[n-2][j] : (v+a[0][j])/2)
            a.splice(n,0,next)
          }
          if (path && recipe.segments < list.length-1) recipe.segments = list.length-1
        }, targets.some(a => a.length >= (path && (kind==='bezier' || recipe.curve==='bezier') ? 64 : 256)))
      })
    }

    function implicit(root) {
      field(root, recipe, 'resolution', 'Resolution', 32, {step:1,min:12,max:60})
      shapes.forEach((s,i) => {
        const title = () => (i+1)+'. '+(i ? (s.op || 'union')+' · ' : '')+s.type
        group(root, s, title(), !i, (body,summary) => {
          if (i) choice(body, 'Operation', {union:'Union',subtract:'Subtract',intersect:'Intersect'},
            s.op || 'union', op => { s.op = op; summary.textContent = title() })
          if (s.type === 'capsule') {
            vector(body,s,'a','Start')
            vector(body,s,'b','End')
          } else vector(body,s,'center','Center')
          if (s.type === 'capsule' || s.type === 'torus') field(body,s,'radius','Radius')
          else vector(body,s,'radii',s.type === 'box' ? 'Half sizes' : 'Radii')
          if (s.type === 'torus') field(body,s,'tube','Tube radius')
          if (i) field(body,s,'blend','Blend radius',0,{min:0})
          button(body,'Remove shape', () => {
            shapes.splice(i,1)
            if (!i) shapes[0].op = 'union'
          }, shapes.length === 1)
        })
      })
      const type = choice(root,'New shape',{ellipsoid:'Ellipsoid',box:'Box',capsule:'Capsule',torus:'Torus'},'ellipsoid')
      button(root,'+ Add shape', () => {
        const params = type.value === 'capsule' ? {a:[0,0,-10],b:[0,0,10],radius:5}
          : type.value === 'torus' ? {center:[0,0,0],radius:12,tube:3}
          : {center:[0,0,0],radii:[10,10,10]}
        const s = {type:type.value,...params}
        shapes.push(s)
        expanded.set(s,true)
      }, shapes.length >= 64)
    }

    function render() {
      parent.replaceChildren()
      const root = element(parent,'div','ge-stack ge-editor')
      if (kind === 'implicit') return implicit(root)
      if (kind === 'mesh') {
        const {vertices,triangles} = recipe
        element(root,'span','',vertices.length+' vertices · '+triangles.length+' triangles')
        if (vertices.length+triangles.length <= 256) {
          points(root,'Vertices',vertices,xyz,true,'vertices')
          points(root,'Triangles',triangles,['A','B','C'],false,'triangles')
        }
        return
      }
      if (kind === 'loft') {
        sections.forEach((s,i) => {
          const title = () => 'Section '+(i+1)+' · Z '+(s.z ?? '—')
          group(root,s,title(),!i,(body,summary) => {
            field(body,s,'z','Position Z',null,null,() => { summary.textContent = title() })
            points(body,'Profile',s.profile,['X','Y'],false,'loft')
            button(body,'Remove section',() => sections.splice(i,1),sections.length <= 2)
          })
        })
        button(root,'+ Add section',() => {
          const last = sections[sections.length-1]
          const section = {z:last.z+10,profile:last.profile.map(p => p.slice())}
          sections.push(section)
          expanded.set(section,true)
        },sections.length >= 128)
        return
      }
      if (['cylinder','sleeve','sphere','ellipsoid'].includes(kind)) {
        if (kind === 'ellipsoid') vector(root,recipe,'radii','Radii')
        else field(root,recipe,'radius',kind === 'sleeve' ? 'Outer radius' : 'Radius')
        if (kind === 'sleeve') field(root,recipe,'innerRadius','Inner radius')
        if (kind === 'cylinder' || kind === 'sleeve') field(root,recipe,'height','Height')
        field(root,recipe,'segments','Segments',32,{min:8,max:128,step:1})
        vector(root,recipe,'center','Center')
        return
      }
      if (kind === 'extrude') field(root,recipe,'height','Height')
      if (kind === 'revolve') field(root,recipe,'segments','Segments',64,{min:3,max:2048,step:1})
      if (kind === 'sweep') choice(root,'Path type',{polyline:'Polyline',spline:'Spline',bezier:'Bézier'},
        recipe.curve || 'polyline', curve => { recipe.curve = curve; render() })
      if (['bezier','spline','sweep'].includes(kind)) {
        const spans = recipe.points.length-1
        const segments = kind === 'sweep' && (!recipe.curve || recipe.curve === 'polyline') ? spans : Math.max(32,spans)
        field(root,recipe,'segments','Segments',segments,{min:1,max:2048,step:1})
        points(root,'Control points',recipe.points,xyz,true,'path')
      }
      if (['extrude','revolve','sweep'].includes(kind))
        points(root,'Profile',recipe.profile,kind === 'revolve' ? ['Radius','Z'] : ['X','Y'],kind !== 'sweep','profile')
    }
    render()
  }

  globalThis.geometryEditor = geometryEditor
})()

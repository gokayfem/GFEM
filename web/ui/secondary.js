;(() => {
 const studies = {
  import: ["Mesh setup", "Static elasticity  ·  Gmsh 4.1 ASCII  ·  Hex8  ·  mm"],
  motion: ["Load and playback", "Cantilever  ·  Linear elasticity"],
  heat: ["Thermal conditions", "One-way thermoelasticity"],
  points: ["Material properties", "Single material point"],
  cycle: ["Material and loading", "Hardening comparison  ·  1D material point"],
  coupon: ["Material and loading", "Small strain  ·  Linear isotropic hardening"]
 }
 const block = (cls, text = "") => {
  const element = document.createElement("div")
  element.className = cls
  element.textContent = text
  return element
 }
 for (const [id, [properties, method]] of Object.entries(studies)) {
  const section = document.getElementById(id)
  if (!section) continue
  section.classList.add("secondary")
  const layout = section.querySelector(".layout")
  const [view, panel] = layout.children
  const name = section.querySelector("h1")
  if (id === "cycle") name.textContent = "Cyclic loading"
  if (id === "coupon") panel.querySelector("form > strong").remove()
  const tools = block("sTools")
  const heading = block("studyTitle")
  heading.append(name, block("sMethod", method))
  tools.append(heading)
  section.querySelector(".kicker").replaceWith(tools)
  if (id === "import") {
   tools.append(section.querySelector(".options"))
   view.classList.add("sMesh")
   section.append(view.querySelector(".caption"))
  }
  const note = block("sNotes")
  note.append(block("kicker", "Study notes"))
  note.append(...section.querySelectorAll(":scope > p, :scope > details"))
  panel.append(note)
  const settings = block("sSettings")
  settings.id = "settings-" + id
  settings.append(block("sHeading", properties), panel)
  if (id === "import") settings.append(panel.querySelector(".actions"))
  const split = block("sDivider")
  layout.prepend(settings, split)
  split.tabIndex = 0
  split.setAttribute("role", "separator")
  split.setAttribute("aria-orientation", "vertical")
  split.setAttribute("aria-controls", settings.id)
  split.setAttribute("aria-label", "Settings width")
  split.title = "Drag or use arrow keys to resize. Double-click to reset."
  const maxWidth = () => Math.floor(Math.min(layout.clientWidth*.6,layout.clientWidth-366))
  const updateSize = () => {
   if (!split.offsetWidth) return
   split.setAttribute("aria-valuemin", "295")
   split.setAttribute("aria-valuemax", maxWidth())
   split.setAttribute("aria-valuenow", settings.offsetWidth)
  }
  new ResizeObserver(updateSize).observe(layout)
  function resize(px) {
   layout.closest("main").style.setProperty("--pane", Math.min(maxWidth(), Math.max(295,px)) + "px")
   updateSize()
  }
  const redraw = () => window.dispatchEvent(new Event("resize"))
  split.addEventListener("pointerdown", event => {
   if (event.button === 0) split.setPointerCapture(event.pointerId)
  })
  split.addEventListener("pointermove", event => {
   if (split.hasPointerCapture(event.pointerId)) resize(event.clientX - layout.getBoundingClientRect().left)
  })
  split.addEventListener("lostpointercapture", redraw)
  split.addEventListener("dblclick", () => {
   layout.closest("main").style.removeProperty("--pane")
   updateSize()
   redraw()
  })
  split.addEventListener("keydown", event => {
   const step = {ArrowRight:12, ArrowLeft:-12, Home:-Infinity, End:Infinity}[event.key]
   if (step === undefined) return
   event.preventDefault()
   resize(settings.offsetWidth + step)
   redraw()
  })
 }
})()

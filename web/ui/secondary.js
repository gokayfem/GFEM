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
   heading.title = method
   heading.querySelector(".sMethod").replaceWith(section.querySelector("#miName"))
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
 }
})()

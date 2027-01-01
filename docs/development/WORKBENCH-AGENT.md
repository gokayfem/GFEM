# One assistant across GFEM

**Research and implementation plan · 1 January 2027**

[GFEM 0.18.0 · 5bd7a3d](https://github.com/gokayfem/GFEM/tree/5bd7a3d129b8c39513d3bb4e0aef0e4c33a67a71)  /  [oh-my-pi · ec57302](https://github.com/can1357/oh-my-pi/tree/ec57302d1316dac599fd11610135eebd3095c6b1)  /  [MCP 2026-07-28](https://modelcontextprotocol.io/docs/2026-07-28/learn/versioning)

**Recommendation** — Put a resizable **Assistant** dock on the right of the workbench. Give it one oh-my-pi (OMP) conversation per open workbench, with explicit targets for actions. Let it use GFEM’s own model, selection, validation, undo and result logic. Expose the same operations to external agents through a separately enabled Model Context Protocol (MCP) server.

The defining interaction is **select something, ask for an edit, inspect the change on the part, keep working in any tab**. A user should be able to close the chat and continue editing the exact objects it created with the normal GFEM controls.

The first release should let someone ask about every workspace and complete one serious engineering workflow in Project. Start with a loaded plate, then a bonded bracket. Both have editable geometry, observable physical consequences and existing fixtures that can catch plausible mistakes.

| If you are deciding… | Start here |
| --- | --- |
| What the user should see | [The conversation](#1-the-conversation) · [The dock](#2-the-dock) |
| Which products to study | [Engineering and cross-industry precedents](#3-research-findings) |
| How to connect OMP | [Architecture](#4-architecture) · [Tool contract](#5-tool-contract) |
| How to keep edits physically meaningful | [Engineering rules](#6-engineering-rules) · [Workspace coverage](#7-workspace-coverage) |
| What to build first | [Delivery plan](#8-delivery-plan) · [Acceptance cases](#9-acceptance-cases) |

This is a design proposal based on source inspection, vendor documentation, project documentation and research papers. The conversations and tool names below are illustrative. No integration was installed or executed. Numerical examples are either attributed fixture expectations or hand calculations.

## 1. The conversation

### Create a part and keep editing it

> **You** — Make an 80 × 50 × 6 mm plate with a 20 mm centered through hole. Keep the left side fixed. Pull the bore to the right with 1 kN total. Use E = 70 GPa and ν = 0.3.
>
> **Assistant** — I’ve highlighted Xmin for the clamp and Bore for the load. I’ll use the global +X direction and distribute 1,000 N over the bore. This idealizes the load without modeling a pin. Review the two highlighted regions before you apply.

The card shows **New part · Plate**, a static structural study, the mesh counts, the exact assigned properties, the selected surfaces and the load arrows. **Edit** opens native fields. **Apply** creates one undo entry. **Run study** is a separate action. The [existing bore example](../../examples/bore.gfem.json) and [mesh recipes](../workbench/MESH-TOOLS.md) supply a concrete reference.

> **You, now browsing the Material library** — Increase the hole to 24 mm, keep the same pull, and compare it to the original.
>
> **Assistant** — I’ll keep the 20 mm version and make a 24 mm variant. I’ll carry over the clamp and the 1,000 N total. The loaded area grows by about 20%. Both variants will use the same elastic properties. I can compare displacement and reactions after you approve the studies.

Keep the conversation visible in the library. Offer **Show changes in Project**. Preserve library navigation and any unfinished material edits. Compare the two *designs* through separate part/study inputs. A captured load case alone cannot preserve the old geometry. GFEM’s [geometry edit planner](../../src/project/project-remesh.js) already returns an independent proposal, and the [regression fixture](../../tests/unit/test-geometry-edit.js) checks the area transition from 375.9682 to 451.1618 mm² with a different, 1,250 N case.

### Investigate an existing assembly from another tab

> **You, in Elements** — Why does my 150 N bracket only react with 114 N?
>
> **Assistant, with the Project study pinned** — The Service case also has a side pressure. It pushes back with 36 N. The applied X force is 150 − 36 = 114 N. I expect −114 N at the clamp. I can show the pressure face and check that against a matching result.

This is an excellent first read-only feature. The [actual bracket file](../../examples/bracket.gfem.json) has **100 N in the part defaults**, study **#2** using case **#5**, and cases **#3** and **#4** providing the source loads. Reading only the part produces a convincing, wrong explanation. Resolve the study and show the calculation.

| Contribution | Where it acts | Applied force in X | Moment about Y / Z at the origin |
| --- | --- | ---: | ---: |
| 1.5 × end load | Wall_Zmax, centroid y = 15, z = 40 mm | +150 N | +6,000 / −2,250 N·mm |
| 1 × pressure | Wall_Xmax, 30 × 30 mm, y = 15, z = 25 mm | −0.04 N/mm² × 900 mm² = −36 N | −900 / +540 N·mm |
| **Combined** | Base_Zmin fixed | **+114 N** | **+5,100 / −1,710 N·mm** |

These are input-side calculations from the recipe, consistent with the [bracket walkthrough](../workbench/PROJECT.md#run-a-model-and-check-the-forces). Report the support reaction as *expected* until a result for those exact inputs exists.

> **You** — Double the side pressure in a new case. Keep Service.
>
> **Assistant** — I’ll combine 1.5 × End force and 2 × Side pressure into a new case on a new study. Service stays selected in the original study. Expected X load falls from 114 to 78 N. The new study has no result yet.

This exercise checks discovery, independent editing, combination factors, signs, units, provenance and the meaning of “keep.” It requires no agent-generated solver code.

## 2. The dock

### One persistent surface

Place a single assistant root beside both `main` and `#gfemSubpages` in the document shell. Reserve a right column across the workspace below the shared chrome. Keep the model tree at left, the viewport and result rail in the middle and the chat at right. Default to about 380 px, resize with the keyboard or pointer, collapse to a rail, and use a dismissible sheet on narrow screens. Preserve draft text, scroll, pins, pending reviews and job status across every switch.

```text
GFEM Mechanical      Find command       Material library   Media   Assistant
Project   Elements   …   Thermal   Materials   …          │  OMP  ·  Review
                                                         │  Viewing   Materials
Model outline   │  Viewport or active subpage             │  Target    Project / #2
                │                                        │  Pinned    Bore   Xmin
                │  Selected regions highlighted            │
                │                                        │  Hole      Ø20 → Ø24 mm
                │                                        │  Pull      +1,000 N X
                │                                        │  Affects   two studies
                │                                        │  Show   Edit   Apply   Discard
────────────────┴────────────────────────────────────────│
Messages / results                                       │  Ask about GFEM…      Send
```

**Viewing** follows navigation. **Target** is what the current request may read or change. **Pinned** refers to exact user selections with roles such as restraint, loading surface or measurement. Show a conspicuous “Editing Project while viewing Thermal” message for a cross-tab edit. New turns can follow the visible workspace unless explicitly pinned. Every submitted turn freezes its own references. A temporary change of view never changes a pending edit.

| Interaction | Contract |
| --- | --- |
| Select a face, object, result or tree entry | **Add to chat** creates a removable reference. Selecting the chip locates the item. Two picks can carry distinct load and support roles. |
| Ask for a change | Show steps and GFEM-supplied values. Offer **Show**, **Edit**, **Apply** and **Discard** together. Editing a card generates a fresh proposal. |
| Request action in a different workspace | Name the destination. Give **Go to target** and **Return**. If unrelated models are open, ask which one. Never overwrite an unsaved editor draft. |
| Finish a task | A compact receipt links to changed tree entries, case, result and the matching undo action. Later manual edits make an old receipt historical. |
| Stop or disconnect | Distinguish **Stop reply**, **Cancel computation**, **Discard proposal**, **Undo edit** and **Disconnect external agent**. Each reports its own outcome. |
| Close or reopen the dock | Keep session state alive during tab changes. Store layout preferences locally. Make transcript retention across restarts opt-in and separate from model files. |
| Replace the project or open a second browser tab | Rotate document identity and invalidate old pins and approvals. Start a fresh context for a replacement project unless the user explicitly links it. Each browser window has its own target. |

Offer **Ask** for inspection and explanation and **Review** for changes. In Review, let reversible display actions such as locating an already loaded selection happen immediately. Show one approval for a coherent set of input edits. A compute, export or external transfer carries its own permission and policy. A model response can request approval but cannot grant it.

### Three details specific to this workbench

1. [The tab controller](../../web/ui/controller.js#L194-L204) hides sibling sections. [Subpages](../../web/ui/subpages.js) hide the entire main area, move dialogs and close the stack on title-bar button clicks. Mount outside both, and exempt the Assistant toggle from that dismissal handler. Otherwise opening chat can close the library the user wants to ask about.
2. [The shell](../../web/templates/studio.html#L21-L25) and [offline builder](../../scripts/build-web.js) compose one page. Preserve that structure. Follow [splitter keyboard behavior](../../web/ui/split.js), [layout minima](../../web/styles/layout.css) and [workbench shortcuts](../../web/ui/workbench.js). Do not let chat Enter, undo or Escape trigger a study, project undo or page dismissal. Announce tool progress and completion to assistive technology without announcing every token.
3. [Command search](../../web/ui/commands.js) knows the workspaces but drives visible controls. Use its labels for discoverability. Extract operations from the underlying handlers. A synthetic click can initialize a solver, replace a draft or depend on which tab happens to be shown.

## 3. Research findings

The closest product to the desired **interaction** is Zoo. The closest model for **sharing tools** is SimScale. Ansys offers a practical precedent for **preview and apply**, and VS Code shows how to keep a conversation available beside an editor. These comparisons describe documented behavior. The proposed transfers are design judgments. Vendor capabilities, research prototypes and community repositories carry different levels of evidence.

### Engineering tools and agents

| Primary source | Documented mechanism | What GFEM should borrow |
| --- | --- | --- |
| [Zoo Zookeeper](https://zoo.dev/docs/zoo-design-studio/zookeeper) and [selection context](https://zoo.dev/docs/faq) | Its in-app agent edits the same KCL files as the modeling tools. It can set up a structural study and present a run review. Zoo distinguishes this from the external MCP workflow. | Make geometry editable in normal GFEM panels. Put the current selection and the proposed study in chat. Start with a credible in-app experience even if some external clients only support text. |
| [SimScale MCP](https://www.simscale.com/technology/mcp/) | SimScale describes shared tooling and audit history across its own and external agents, covering CAD, boundary conditions, contacts, meshing and results. External agents supply their own engineering methods. | Give oh-my-pi and third-party clients the same physics checks. Distribute expert workflows as reusable recipes. Keep correctness checks in GFEM itself. |
| [Ansys PyMechanical-MCP](https://github.com/ansys/pymechanical-mcp) and [connection behavior](https://github.com/ansys/pymechanical-mcp/blob/main/doc/source/user_guide/overview.rst) | The Ansys project lists object discovery, separate property preview and apply tools, solving, result summaries and scripting. Model tools appear after connection. | Expose scoped discovery and preview. Recheck project access on every operation even if a client caches the tool list. Omit arbitrary script execution. |
| [COMSOL Multiphysics v2027 release](https://www.comsol.com/blogs/introducing-comsol-multiphysics-v2027-system-level-modeling-and-agentic-ai-workflows) and [setup guide](https://www.comsol.com/support/learning-center/article/setting-up-the-comsol-mcp-server-to-integrate-ai-agents-168382) | An external agent can create, edit, solve and inspect a model in a live client–server session. The engineer can inspect and edit the same model in Desktop. | Keep one authoritative open project. Show the agent’s target and pending change in the workbench. Detect manual edits between proposal and acceptance. |
| [Autodesk Fusion desktop MCP](https://help.autodesk.com/cloudhelp/ENU/Fusion-MCP/files/FMCP-OVERVIEW.htm) | The local server acts on a live Fusion document. The data server has a different role. | Label a live connection with the exact window and document. Distinguish editing the open project from generating an independent file. |
| [Fusion Compute MCP](https://www.autodesk.com/products/fusion-360/blog/fusion-compute-mcp/) | Autodesk’s public beta announcement distinguishes live desktop actions, data management and isolated cloud sessions. Compute exposes a broad TypeScript interface through one execution tool. | Borrow isolated sessions for competing designs. Prefer constrained modeling operations for local projects. A single execution tool can hide very broad permissions. |
| [Ansys SAF / GLOW MCP](https://saf.ansys.com/version/stable/user_guide/backend/apis/mcp_server.html) | An experimental, opt-in server exposes solution steps, fields, file handles and long transactions. The docs flag missing authentication and large files entering model context. | Return job IDs and bounded result queries. Keep large fields local. Publish trusted study-specific guidance separately from user project text. |
| [AgentFEM MCP](https://github.com/haoming-luo/agentfem-mcp) | This project documents seven top-level tools including scoped discovery, validation, background jobs and compact trust summaries. It separates program success and scientific acceptance. | Keep the public vocabulary small. Answer “what failed?” from a run record without repeating a solve. |
| [benchwire/mcp-fea](https://github.com/benchwire/mcp-fea) | Its authors describe a face inventory with axes, centroids, areas and bounds, validation codes and a reaction check. Compute is remote. | Give the agent a face table before it asks for loads. Borrow the checks while keeping GFEM’s default path local. |
| [FreeCAD MCP Server](https://github.com/JakobThiessen/FreeCad_MCP_Server) | This community project puts FEM behind an optional toolset, blocks free Python by default and documents limits such as ideal bonding without general contact. | Advertise exactly which assemblies, constraints and result fields each study supports. Reject an unsupported joint before a proposal can be accepted. |
| [CAE Agent Hub’s CalculiX adapter](https://github.com/Finishsomething/CAE-Agent-Hub-ansys/blob/main/MCP/CalculiX/README.md) | A community file-based example exposes editable design variables, writes a new input deck, then checks solver messages and status output in addition to process exit. | A file-based first release can preserve the input and emit a reviewable variant. Distinguish process completion, solver success and usable results. |

### How other tools represent intent

| Primary source | Mechanism | What GFEM should borrow |
| --- | --- | --- |
| [Onshape FeatureScript](https://cad.onshape.com/FsDoc/modeling.html) and [Ansys named selections](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/wb_sim/ds_selection_name_ns.html) | Onshape distinguishes reusable geometric criteria from transient matches. Mechanical can scope by explicit picks or criteria such as location and size. | Save intent and the resolved patch separately. On regeneration, compare owner, area, centroid, normal, count and extent. Require review if a face splits or moves unexpectedly. |
| [Ansys Mechanical force scoping](https://ansyshelp.ansys.com/public/Views/Secured/corp/v252/en/wb_sim/ds_Force_Load.html) | Face-scoped force can be distributed using the total selected area. The manual also documents exceptions for overlapping loads. | Distinguish total force across a union, force per face and pressure. Display the resulting vector and moment about a named origin. Never infer overlap behavior from another solver. |
| [SOLIDWORKS Load Case Manager](https://help.solidworks.com/2021/english/SolidWorks/cworks/HIDD_LOAD_CASE_MANAGER.htm?format=P&value=) | Primary cases can be combined with equations in one place. | Show editable factor rows and a preview of the resulting force and moment. Label GFEM combinations as snapshots. |
| [VS Code Chat view](https://code.visualstudio.com/docs/agents/run/chat-view) and [element pick](https://code.visualstudio.com/docs/agents/agents-tutorial) | A conversation stays beside editors and tools. A picked page element becomes explicit chat context. | Support viewport-to-chat and chat-to-viewport navigation. Persist the prompt while the user visits another tool. |
| [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/) | A lightweight outline, targeted design context and a screenshot are separate reads. | Return a project tree first, then selected regions and numeric evidence. Make images optional. Never infer force or stress from arrow length or color. |
| [Excel Copilot](https://support.microsoft.com/en-gb/excel/copilot/get-started-with-copilot-in-excel) | Users can review a plan or edit through native workbook features. | Return editable GFEM inputs, including a visible load-case equation, alongside the explanation. |
| [Notion Agent](https://www.notion.com/help/notion-agent) | Page-specific actions and explicit @ references complement current-page context. | Offer `@part`, `@case`, `@selection` and `@result` pickers. Resolve typed names to revision-bound references. |
| [Unity Spark](https://docs.unity.com/en-us/unity-spark/create/assistant/agent-plan-mode/about-agent-plan-mode) | Plan and action modes have different behavior and permission prompts. | Make the current authority visible. Allow a read-only review session for a colleague’s project. |
| [AI GIS AGENT for QGIS](https://plugins.qgis.org/plugins/ai_gis_agent/) | A third-party plugin offers hosted planning, review of local operations and per-session external MCP. | Show what leaves the machine, which project is connected and a disconnect control. Offer external access independently of the in-app assistant. |
| [Terraform saved plans](https://developer.hashicorp.com/terraform/docs/glossary) and [Revit transaction groups](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-API-MainReference/files/html/158471e4-5554-16ed-f9bf-f7499b86309c.htm) | Terraform can apply a specific saved plan. Revit groups multiple committed transactions under one undo entry. | Apply the exact reviewed proposal once. Group geometry, material, support and load edits into one named undo step. |
| [OpenUSD variant sets](https://openusd.org/26.08/intro.html) | Authors can switch independent design variations without destroying the original. | Keep material and geometry variants separate from load cases. Record the baseline and changed inputs for each comparison. A design variant and a physical assembly have different meanings. |
| [VS Code agent checkpoints](https://code.visualstudio.com/docs/agents/guides/get-agent-back-on-track) | Restoring tracked edits leaves completed external actions in place. | Separate stop agent, cancel job, discard proposal and undo model edit. State which exports, results or charges survive each action. |
| [QGIS graphical modeler](https://docs.qgis.org/3.10/en/docs/user_manual/processing/modeler.html) | A series of processing steps can become a repeatable operation. | Let users save a reviewed sequence as a recipe with parameters, required selections and acceptance checks. Rebind targets at reuse. |

### What the research suggests measuring

[FEABench, Table 5 and section 5.1](https://arxiv.org/html/2504.06260v1) reports a useful gap. On 15 COMSOL problems the multi-turn Gemini 1.5 Pro experiment achieved **0.88 mean line executability**, yet only **2 of 15** produced an output judged to contain a valid target. Numerical accuracy was a further test. The authors also describe a default temperature that happened to be close to a reference. This small historical experiment cannot estimate the performance of today’s OMP models. It gives GFEM a reason to measure the requested physics independently of tool success.

[FeaGPT](https://arxiv.org/abs/2510.21993) describes a geometry → mesh → simulation → analysis sequence. [AIDE](https://arxiv.org/abs/2612.25217) investigates simulation-guided optimization with multiple agents in a specialized design domain. Treat these as research precedents. For GFEM, start with one planner and deterministic checks. Later let a second agent critique an immutable proposal or compare bounded variants. Give only one writer authority over each document.

## 4. Architecture

### Keep the browser authoritative for a live document

```text
GFEM workbench in one browser window
  Assistant dock ── prompts, visible events, Stop ────────────┐
  Project / Elements / other workspace adapters              │
       ↕                                                     │
  GFEM operations  ←── scoped requests ──────────────┐       │
  target resolution · proposal · checks · approval   │       │
  commit · undo · result receipts                    │       │
       ↕                                             │       │
  existing model and authorized worker paths         │       │
                                                     │       │
Paired local companion                               │       │
  request router per workbench window ───────────────┘       │
       ↑                                     ↑              │
  external MCP adapter, opt-in     restricted OMP SDK session┘
       ↑                                     ↕
  MCP client via stdio             selected model provider
```

The dock connects to a **local companion** for model access. The companion runs OMP and forwards typed tool calls. The browser owns the current open model, proposals, selections and approval UI. External agents take a separate route through the same permitted operations. They need no OMP session. Avoid sending one agent through another to perform an ordinary edit.

| Option | Strength | Cost or constraint | Decision |
| --- | --- | --- | --- |
| OMP SDK in a local Bun companion | Direct tool registration, event handling and explicit restrictions | Ship or require a compatible runtime and handle connection lifecycle | **Preferred for the panel** |
| OMP child process via RPC | Clear process separation, host-supplied tools, works with a non-Bun host | Must implement message framing, lifecycle, permission handling and prove tool isolation for that release | Alternative when hosting an existing executable |
| External OMP client connected to GFEM MCP | Useful for terminal users and other agents | An MCP server by itself does not place a chat inside GFEM | Support alongside the panel |
| [WebMCP](https://developer.chrome.com/docs/modern-web-guidance/guides/webmcp/webmcp) | Allows a browser agent to discover page tools | Chrome describes an evolving experimental interface. Browser support and OMP integration need separate verification | Future adapter |
| Remote hosted agent | Removes the local runtime requirement for a web user | Changes confidentiality, identity, operating cost and offline behavior | Defer until an explicit hosted use case |

### How to embed oh-my-pi

The [official SDK guide](https://omp.sh/docs/sdk), [pinned SDK guide](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/sdk.md) and [package manifest](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/packages/coding-agent/package.json) identify `@oh-my-pi/pi-coding-agent` **19.9.1** at the audited commit and require **Bun ≥ 1.4.4**. The [repository overview](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/README.md) contains a Node SDK label. Plan against the specific SDK documentation and package engine requirement. Keep GFEM’s existing [Node build](../../package.json) independent. Verify the release and runtime on each target OS before distribution.

1. **Start isolated.** Create one `createAgentSession` per workbench connection in a dedicated clean directory with explicit provider, settings and trusted tools. Use `SessionManager.inMemory()` initially. Disable discovery of project context, skills, rules, hooks and extensions. Treat provider logging, memory and local diagnostics as separate retention decisions. Inspect the effective tool list before the first prompt.
2. **Use a real allowlist.** Set `restrictToolNames: true`, `allowRestrictedCustomTools: true`, `toolNames` containing only the host-supplied GFEM tool names, and matching `customTools`. Disable ambient MCP, LSP and extension discovery in this session. [The SDK](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/sdk.md#built-ins-and-filtering) and [registration logic](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/packages/coding-agent/src/sdk.ts#L4596-L4616) explain why names alone are insufficient and why restricted sessions otherwise drop custom tools. The internal session therefore calls a GFEM adapter directly. Keep external MCP separate.
3. **Supply a compact context.** On Send, gather the exact target, active view, selected items, version, units, dirty flags and available operations. Fetch details on demand. Supply trusted methodology from a versioned GFEM guide. Quote project notes as untrusted data. Keep coordinates, raw fields, external documents, credentials and provider keys out of normal messages.
4. **Stream visible events.** Subscribe once, send the prompt, show public text deltas and named tool start/completion receipts. Track a turn ID and sequence. Distinguish `agent_pause` from `agent_end` and a chat turn from a GFEM job. Wire Stop to `session.abort()`, handle pending approvals independently, unsubscribe and dispose on disconnect. See [SDK event semantics](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/sdk.md#event-subscription-model).
5. **Validate the alternative separately.** [OMP RPC](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/rpc.md) exposes `set_host_tools` and `host_tool_call` over newline-delimited stdio. Track `prompt_result` and `session_settled` separately. RPC drives OMP. MCP exposes GFEM. Merely registering host tools does not demonstrate that unrelated built-ins are unavailable.

### Deployment and trust

Preserve the [standalone offline application](../../README.md). A connected launch should serve a matching workbench build from the companion on loopback under the same origin. One user action pairs the specific browser window. Offer a clear disconnected state and a way to revoke access. Never probe local ports automatically from GitHub Pages or a downloaded file.

- **Connection** — Bind to loopback only, enforce an exact Host and Origin allowlist, use a short-lived one-time pairing proof, authenticate messages and protect against cross-site requests. Do not accept arbitrary origins or `Origin: null`. Give a new window a new scoped connection. Keep keys out of browser storage, model files and transcripts.
- **Privacy** — “Runs locally” describes the companion. A remote model can receive requests and returned summaries. Show the provider and outgoing context before enabling it. Offer an approved local model path where available. Use OS restrictions in addition to tool restrictions. A normal external coding client may have its own independent filesystem or shell access.
- **Authorization** — Restrict scopes independently for read, highlight, propose, compute, export and external transfer. Keep approval outside model-controlled data. The companion and browser both reject unsupported operations. An MCP client gets only the project and permissions the user paired. Disable generic JavaScript, shell, arbitrary file/URL access, raw model replacement and tool installation.
- **Recovery** — On connection loss keep manual editing available, expire pending authority, show the last acknowledged operation and reconcile receipts on reconnect. Never replay edits or restart interrupted work automatically. Mark jobs interrupted if their workers disappear.
- **Packaging** — Pin audited dependencies. GFEM and [OMP](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/LICENSE) use MIT terms for original code. Review their third-party notices separately before redistribution. Keep the agent optional.

See [MCP security guidance](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices), [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) and [OMP discovery behavior](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/mcp-config.md). These controls are proposed implementation requirements. No security audit has been performed.

**Current behavior** — The [companion](../../tools/agent/companion.mjs) resolves the OMP model when the browser pairs. The dock shows the provider and model before the first prompt, and each prompt must name that model. OMP model fallback is disabled. Turns are capped at five minutes and 40 tool calls, and the dock waits for the companion to confirm a stop. The temporary session folder is removed on disconnect and shutdown. See [Assistant setup](ASSISTANT.md#set-up-omp).

## 5. Tool contract

### Small shared vocabulary

Define one versioned GFEM operations module. Give it two adapters, for OMP custom tools and MCP. Share the schemas, permission checks, target resolution, errors and receipts. Inside GFEM, workspace adapters may implement different subsets. An unsupported operation should expose a reason and a useful next action. An inactive or unopened module can describe itself without initializing a model.

The following **11 proposed tools** cover the workflow. Use scoped queries instead of one tool per button. At the audited version, [OMP can group servers with more than 12 active tools into a namespace](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/mcp-config.md#large-servers-as-namespaces). This setting controls presentation. MCP has no such 12-tool requirement.

| Tool | Inputs and result | Effect |
| --- | --- | --- |
| `describe` | Scope or topic → supported workspaces, operations, limits, units and unavailability reasons | Read |
| `inspect` | Document and workspace, optional study/item, requested fields, cursor → compact tree, effective case, linked studies, current selection or existing diagnostics | Read |
| `resolve_region` | Part/mesh revision and named group, typed plane or pick → exact candidates, measures, ownership and selection handle | Read within budget |
| `focus` | Valid handle and view intent → highlight, reveal or offer navigation to the target | Reversible view only |
| `propose` | Target, base revision, request ID and bounded typed operations → candidate ID, affected inputs, warnings, before/after values and invalidated results | Stage only |
| `review_status` | Proposal ID → pending, rejected, expired, superseded or applied with receipt | Read |
| `request_compute` | Study, input revision, job kind and budget → pending approval or authorized job ID | Compute gate |
| `job_status` | Job ID → stage, status, progress when available, warnings and result handle | Read |
| `cancel_job` | Owned job ID → acknowledged state or already finished | Scoped control |
| `query_result` | Result, field, region, statistic and frame → quantity, unit, location, scope and trust information | Read |
| `compare_results` | Result handles and requested metric → input differences, compatibility checks and comparable deltas | Read |

Keep graphics, large fields and meshes in GFEM. Return a short table with stable handles, pagination and links to the full local evidence. Use structured results plus a text fallback, and give each typed operation a closed schema with required units, finite values, enums and range checks. Use `describe(topic)` for detailed help. Arbitrary property paths, scripts and generic click commands defeat this contract.

### How a request could look

Illustrative **arguments to `propose`** for the bracket after resolving the active study. These are proposed interface fields, outside the current GFEM project format.

```json
{
  "document": "doc_7",
  "workspace": "project",
  "baseRevision": 41,
  "requestId": "turn_12_edit_1",
  "studyId": 2,
  "operations": [
    {
      "op": "study.duplicate",
      "as": "trial",
      "name": "Double side pressure"
    },
    {
      "op": "case.combine",
      "study": "trial",
      "name": "Pressure trial",
      "terms": [{"id": 3, "factor": 1.5}, {"id": 4, "factor": 2}]
    }
  ]
}
```

The companion binds `doc_7` to an authorized window using transport credentials outside the prompt. `trial` is a temporary alias confined to this proposal. The returned card identifies the source, new study and case, unchanged original, 0.08 MPa side pressure, +78 N total X force and no computed results. No commit has happened.

**Apply is a trusted GFEM action.** The user reviews the exact staged candidate. GFEM checks document, expected revision, target identity, operation scope, expiry and a digest of the candidate. Commit the candidate once or discard it in full. Store the receipt under the request ID. Retrying identical arguments retrieves that receipt. Reusing the ID with different arguments fails. The model has no `approved: true` switch. A future unattended file workflow should be separately authorized to create new outputs in a bounded directory.

Example recoverable errors include `AMBIGUOUS_REGION` with candidates to highlight, `STALE_TARGET` with the changed owner, `DIRTY_EDITOR` with the owning tab, `UNSUPPORTED_COMBINATION` with conflicting terms, `UNIT_MISMATCH` with expected dimensions and `COMPUTE_DISABLED` with the local policy reason. Error suggestions may request a choice. They cannot silently weaken a constraint.

### MCP interoperability

- **Start local** with a small stdio server that relays to the paired workbench. Use the [official TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/index.md) and [OMP’s server authoring guidance](https://omp.sh/docs/mcp-authoring). Keep stdout protocol-only. When the companion is absent, return a disconnected status. Never silently edit a separate disk copy.
- **Target the verified revision.** [MCP 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog) is stateless at the protocol layer. Implement `server/discover`, version metadata, deterministic lists and required cache fields through the SDK. Use private cache scope for user information and zero freshness for volatile reads where applicable. Check [legacy interoperability](https://modelcontextprotocol.io/docs/2026-07-28/learn/versioning) separately before claiming support for handshake-era clients. [OMP’s protocol source](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/packages/coding-agent/src/mcp/protocol.ts) describes both eras.
- **Avoid global state.** [OMP may share a stdio server and cache tool lists](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/mcp-config.md#where-servers-run-and-when-they-are-shared). Keep no process-wide “current project.” Bind every operation to an explicit authorized target. Keep the catalog stable, return current per-document capabilities from `describe` and recheck permissions on every call, even after reconnect.
- **Support minimal clients.** Use [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) with input/output schemas, object-shaped `structuredContent` plus serialized JSON text fallback, and `isError` for execution failures. Tool hints describe effects and cannot authorize them. Returning the status of a failed job is a successful read. [OMP’s tool bridge](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/packages/coding-agent/src/mcp/tool-bridge.ts#L451-L475) preserves structured object results.
- **Make enhancements optional.** Offer resources for study summaries, region tables and run receipts, for example `gfem://doc_7/studies/2/revisions/41`. Offer prompts for reviewing restraints or comparing cases. Keep a tools-only path. [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) could present a compact interactive change card in compatible external clients. GFEM’s own dock remains the full editor.
- **Handle long jobs explicitly.** Use application job handles and polling as the baseline. The [2026 release](https://blog.modelcontextprotocol.io/posts/2026-07-28/) moves tasks into an extension. A client abandoning a [transport request](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) is distinct from canceling an accepted job. Add extension support after interoperability tests.
- **Keep the directions clear.** To use OMP as an external client, the user can later register the installed GFEM server as a stdio entry under `mcpServers` in a trusted [OMP configuration](https://github.com/can1357/oh-my-pi/blob/ec57302d1316dac599fd11610135eebd3095c6b1/docs/mcp-config.md#preferred-config-locations). The built-in dock needs no user-edited MCP file. Giving its agent access to third-party MCP servers is a separate, deferred permission.

## 6. Engineering rules

### Identity and change control

**Current behavior** — [Project v1](../../src/project/project.js#L55-L115) stores parts, cases and studies. `resolve` overlays the active case’s loads, supports and gravity on the part. `seq` allocates IDs. `stamp` and `sameInputs` compare study inputs and dependencies. The [editor](../../web/ui/project.js#L130-L161) manages frozen snapshots, a bounded undo history, result invalidation and browser recovery.

**Proposed change** — Maintain a separate document instance ID and a monotonically advancing revision for every manual edit, approved edit, undo and replacement. Keep a distinct selection/view revision. `seq` can remain unchanged when a load changes. `stamp` can contain the whole model and should stay local. Do not add ad hoc fields to the strict v1 JSON. Keep a local journal and portable, optional provenance record alongside it.

- **Snapshot** the exact document, workspace, part, study, active case or defaults, dependencies, units and pending manual drafts. A load index is meaningful only within its case and revision.
- **Plan** on an isolated candidate. `P.draft` shares nested objects. Use copy-on-write or clone touched structures. Validate the complete candidate. Discard it on any failed step. Report which cases, linked studies and cached results would change.
- **Apply** through a shared version of the existing editor commit path. Detect an open editor or active worker before committing. The current `set` and `pick` functions call `stop`. A background agent must never silently cancel a user’s run. If the user changes inputs while reviewing, require a refreshed preview. Treat an autosave failure as an unsaved in-memory edit.
- **Keep one writer** per document. Proposals can be compared from one base revision. Only one can commit against that base. Treat cross-workspace transfers as explicit handoffs with source and destination receipts. Promise a single undo only within an owner that can actually roll back the whole operation.

### Creating, selecting and combining

| Request | GFEM operation and guard |
| --- | --- |
| “Make a bracket with a cutout.” | Use [`GFEMMeshTools.create`](../../src/mesh/mesh-tools.js) and `P.addModel` with the saved recipe. Disjoint boxes meeting at faces share nodes. Reject overlapping solids, edge-only joints, invalid sizes and unconfirmed placeholder materials before solving. |
| “Hold this end.” | Resolve a named group, exact viewport pick or plane against the part. Reuse [plane, grow and measure](../../src/mesh/facet-selection.js). Display facet/node counts, area, owner, bounds and direction where meaningful. Prefer a highlighted choice if multiple patches fit. A directional group may include cut walls. |
| “Fix X but leave the other translations free.” | Compile to `[0, null, null]` in the stated basis. Zero prescribes motion. Null leaves it free. Check active degrees of freedom and conflicts through [the contract](../../src/project/contract.js). Never add a hidden restraint to cure an unstable model. |
| “Use this material.” | Identify the exact [catalog card and source](../../materials/LIBRARY.md), show copied properties in project units and missing properties for the study. A grade name can match several records. Preserve provenance when copying. |
| “Change the bore.” | Prefer [`planGeometryEdit`](../workbench/PROJECT-REMESH.md) for eligible generated plate/sleeve recipes. Use `plan` for eligible remesh transfers. Check unused groups and inactive cases. If the target disappears or a partial patch cannot transfer, stop and request reselection. A general CAD topology history is outside this feature. |
| “Move a part.” | The [existing transform](../workbench/TRANSFORM.md) creates an independent structural copy. Explain whether directions and origin move with it. It does not create a joint between parts. |
| “Join these bodies.” | Distinguish a shared-node bond, contact, separate instances and geometric union. Putting parts in the same project does not connect them mechanically. Use a conformal recipe or a supported [STEP conversion](../workbench/CAD-IMPORT.md) with verified interfaces. Keep contact and general Boolean editing outside the first release. |
| “Combine cases.” | [`GFEMCombination.add`](../../src/project/case-combination.js) creates a weighted snapshot and switches the chosen study to it. Require same part, compatible linear static context and matching restraints, basis and prescribed values. Duplicate the study first to preserve the baseline. Do not scale supports or add stress maxima. |
| “Add heat to this structural study.” | Use an explicit same-part thermal dependency in [Project execution](../../src/project/project.js#L280-L304). A separately open Thermal demonstration has its own geometry. Do not transfer unrelated temperatures by matching names. |

### Load semantics and result evidence

Use the [quantity parser](../../src/materials/quantities.js) and [workspace semantics](../workbench/WORKSPACE.md). Project mechanics use mm, N, s, tonne and MPa. Require explicit dimensions or a visible confirmed default. Record the reference frame, sign and application point. For “put 500 N on both holes,” ask whether it is **500 N over both** or **500 N each**. A total force is distributed. A nodal vector repeats per node. Pressure acts along surface normals and traction has a vector direction. Positive pressure pushes into the solid. A symmetric closed bore can have a near-zero net pressure force with substantial local loading. Inspect pressure, covered area and local directions too.

Two details deserve dedicated tests. [Remote loads](../audit/LOADS.md) use absolute points and N·mm in Elements, while Static Structural uses offsets and N·m. Also [pressure maps](../workbench/PRESSURE-MAP.md) enter through structural options at execution. A preview of the resolved model alone can omit them. Reject unsupported mapped combinations until the preview and solver process identical effective loads.

Separate three levels of evidence in the UI.

1. **Inputs reviewed** — Show assigned regions, converted values, missing properties, connectivity concerns and expected force/moment about a named origin. Cheap metadata reads must never escalate to [`inspect`](../../src/project/model-check.js), which can assemble and factor a stiffness matrix. Put deep model checks behind the compute gate.
2. **Computed** — Attach job and result IDs, exact input/dependency revision, engine, solver, mesh, case, field definition, units, frame and warnings. For static structural results read [`balance`](../../src/project/reactions.js), residual and displacement from native output. Report force and moment separately. Include obstacle, ground or inertia terms where relevant. Distinguish error, paused, canceled, stale and missed refinement from completion.
3. **Interpretation supported** — Show which checks passed, failed or were unavailable. Compare reactions and moments with an independently assembled expectation, then [refinement evidence](../physics/CONVERGENCE.md) for the requested quantity. Disclose stress recovery method, singularities near clamps, and excluded physics. A small residual or attractive contour cannot establish load correctness, mesh convergence or safety. Never infer a safety factor from an unidentified material or a default strength.

Compute tolerances belong to a reviewed study-specific verification policy. For ordinary static cases use both absolute floors and relative scales from individual load magnitudes and characteristic moment arms. Dividing by a near-zero net force can make a valid balanced case look unreliable. For comparisons disclose changed inputs and refuse misleading differences between incompatible quantities, frames or averaging rules.

## 7. Workspace coverage

**Available everywhere** means the conversation follows the person. **Able to act** means the owning workspace has declared that exact operation for its current state. GFEM has [12 main tabs](../../web/templates/studio.html#L23) and additional [full-workspace pages](../../web/ui/subpages.js). These surfaces retain different models, units and result lifetimes.

Each adapter should report `unopened`, `ready`, `draft`, `busy` or `unavailable`, the document/revision it owns, available reads, permitted operations and any activation cost. Use [the study guide data](../../web/assets/tasks.json) to explain capabilities, with the live adapter as authority for current availability. Start with read access where the owner can supply it without running work. The actions below are a staged roadmap.

| Workspace and existing owner | Useful action in the persistent thread | Important restriction or dependency |
| --- | --- | --- |
| [Project](../../web/ui/project.js) | Build a plate, pipe or bonded bracket, assign materials/supports/loads, capture and combine cases, compare results. | First full editing target. Resolve active cases and dependencies. Demo initialization can invoke a run. |
| [Elements](../../web/ui/elements.js) | Pick or grow a face region, inspect assignments, bring a checked draft back into Project. | Distinguish a linked copy from an independent case. Protect pending JSON and property edits. Honor the [owner token](../../web/ui/project.js#L901-L926). |
| [Static Structural](../../web/ui/controller.js) | Identify regions on bars, shafts, links and flanges. Stage supported geometry and load changes. | Current refresh invokes solve. Split input preparation from execution before exposing a write. |
| [Particle Fluids](../../web/ui/fluids.js) | Explain fluid parameters and available snapshots. Later stage scene edits. | A preset or material edit can reset a run. Keep live simulation, stepping and capture behind compute controls. |
| [Surface Meshing](../../web/ui/remesh.js) | Inspect the surface source and quality. Plan a handoff for later volume meshing. | A triangle/quad skin is insufficient to claim a validated 3D structural volume mesh. |
| [Print](../../web/ui/printing.js) | Identify the undeformed source and explain existing checks or orientation. | Print is an explicit copy. Distinguish geometry changes, slicer estimates and actual exports. |
| [Imported Mesh](../../web/ui/import.js) | Inspect imported extents, declared units and accessible groups. Suggest a supported transfer. | Preserve the original file and IDs. Keep separate desktop STEP conversion explicit. |
| [Dynamics](../../web/ui/motion.js#L214-L218) | Query a saved frame, tip history or displacement with units. | First activation can call `solve()`. Do not navigate to obtain a read. |
| [Thermal](../../web/ui/heat.js) | Explain available time, method and boundary temperatures. | Tab activation or resize calls update, which can compute. Distinguish this bar from a Project thermal study. |
| [Plasticity](../../web/ui/coupon.js#L147-L153) | Compare a saved loading/unloading curve and the settings that produced it. | First activation can solve. Show when displayed data predates edited inputs. |
| [Materials](../../web/ui/points.js) | Explain the selected constitutive response and identify its parameters. | A response curve, a library card and an assignment on a particular part are three different objects. |
| [Cyclic Loading](../../web/ui/cycleplot.js) | Compare isotropic and kinematic hardening at the same strain. | Respect GPa/MPa and percent conversions. Avoid treating a demonstration as calibrated part behavior. |
| [Material library](../../web/ui/catalog.js), [Units](../../web/ui/convert.js), [Study guide](../../web/ui/guide.js) | Find candidate cards, compare properties, convert quantities and answer capability questions. | Carry a pinned target through the subpage. Changing display units never rescales stored geometry. |
| [Media](../../web/media/media.js) and [Examples](../../web/ui/shader-gallery.js) | Identify the source study, field, frame and magnification from existing metadata. | Keep playback, rendering, encoding and export separate. [Display motion](../media/MEDIA-SOURCES.md) can reuse a single solved state. Do not equate it with a transient analysis. |

**A cross-tab example** — The user picks two surfaces in an Elements copy, visits Material library to choose a sourced alloy, then asks to apply the change to Project. Read the linked owner and its original revision, confirm that both surfaces still map, route material data to the part and loads to the selected case, then show the affected studies. If the Project changed while the copy was open, offer to reopen the linked version or save an independent copy. Do not guess a replacement patch.

## 8. Delivery plan

Each increment produces a usable capability. Names in the “proposed work” column are planning suggestions. Links point to existing sources. Start with a local, paired, one-user workbench. Keep the existing browser-only build usable without OMP.

| Order | Proposed work | Ready when |
| --- | --- | --- |
| **1. Shell and context** | Mount the dock in [studio](../../web/templates/studio.html), add dedicated chat UI and styles in `web/ui` and `web/styles`, register them in [build-web](../../scripts/build-web.js). Publish workspace and subpage changes, including draft and selection events. | A draft question, a reference and scroll position survive all 12 tabs, nested subpages, resize, collapse and Back. Unopened tabs need no initialization to report availability. |
| **2. First OMP conversation** | Create an optional `tools/agent` companion with its own pinned dependencies. Connect only `describe`, `inspect`, `resolve_region` and safe `focus`. Add an explicit owner adapter inside [Project](../../web/ui/project.js), backed by [outline selections](../../web/ui/outline.js). | Ask “Why 114 N?” from a different tab. Show case #5 and its contributors without solving. Stop, disconnect, stale pin and provider error all leave the model usable. |
| **3. Native edits** | Add a shared planner in `src/project`. Extract supported edits from [loads](../../web/ui/project-loads.js), [supports](../../web/ui/project-support.js), [geometry](../../web/ui/project-geometry.js) and [remesh](../../web/ui/remesh.js) paths. Route manual and agent proposals through the same validation and commit functions. | Create the plate, change its diameter, discard an edit, accept another and undo it once. Preserve old geometry on comparison. Change a support or force on the intended case only. |
| **4. External MCP** | Generate MCP descriptors and OMP custom tools from the same versioned contracts, sharing the proposal engine. Implement explicit pairing and revocation. | An external client can inspect the same document and submit a review that appears in the dock with its origin. Equivalent inputs produce the same normalized change. No external write bypasses local review. |
| **5. Engineering evidence** | Add gated deep checks and job/result adapters over [Project’s worker](../../web/ui/project.js#L758-L812), [study inputs](../../src/project/project.js) and [reaction ledger](../../src/project/reactions.js). Extend to approved comparisons, bounded by time, memory and study count. | A mock worker demonstrates progress, cancellation, failure and stale results. On an authorized test host, compare actual outcomes to independent references before enabling runs. |
| **6. Whole-workbench actions** | Add Elements handoff, material targeting and combinations, followed by separate adapters for each remaining row above. Refactor automatic solve-on-open or solve-on-edit paths before enabling them. | Each workspace advertises tested operations and clear exclusions. A mixed workflow preserves object identity, dirty inputs and run ownership. |
| **7. Reusable studies** | Save reviewed parameterized recipes, constrained design variants and optional independent review agents. Reuse [batch support](../development/BATCH.md) only within an approved budget. | A saved recipe cannot reuse an old approval, overwrite its baseline or silently infer new boundary groups. |

**First release** — Deliver steps 1–4 with the bore workflow and bracket explanation, plus read-only interrogation of compatible existing results. Define the contracts for step 4 alongside step 2. Defer autonomous runs, arbitrary CAD modeling, broad scripting and multiple simultaneous writers. The first release should be valuable on an open model even when compute is disabled.

**Compute policy** — Keep input review, checks that prepare a solver, solves, rendering and encoding distinct. A deployment can prohibit work independently of the chat. Apply the same policy to manual handoffs, agent actions, previews and automatic activation. If a host permits only static inspection, expose metadata and existing results without invoking compute. Never resume interrupted work automatically.

## 9. Acceptance cases

The following are proposed tests. Existing files are sources for expected behavior. They were read as text and were not run for this research. Implemented coverage for parts of the interoperability and trust cases lives in the [MCP bridge tests](../../tests/unit/test-assistant-mcp.js), the [companion tests](../../tests/agent/server.test.mjs) and the [dock test](../../tests/browser/ui-assistant.cjs).

| Test | Required observation |
| --- | --- |
| **Panel continuity** | Navigate main tabs, nested library → editor → Back, help, search and Media with an unsent draft. One OMP session remains. No accidental dismissal, duplicate send, activation or new job. Test narrow screens, keyboard focus and a second window. |
| **Target drift** | Start “fix this” on a Project face. Switch to Thermal and then change that project manually. The original request stays tied to Project and the old proposal expires. Undo and reopen must not resurrect its authority. |
| **Bracket snapshot** | [Bracket](../../examples/bracket.gfem.json) returns +114 N and the two origin moments above. Moving the origin to z = 10 mm gives +3,960 N·mm about Y. The doubled-pressure variant gives +78 N, leaving Service unchanged. |
| **Geometry transfer** | [Plate and pipe fixtures](../../tests/unit/test-geometry-edit.js) preserve named assignments or reject altered groups. Keep total force fixed under radius changes. Hold pressure intensity fixed and verify the new resultant on an open planar end. |
| **Boundary intent** | Ask for “500 N on both holes” without distribution or direction. Ask for missing facts before applying. Reject empty groups and inactive restraints. Detect conflicting supports and multiple loads on the same facets. See [load contract tests](../../tests/unit/test-load-contract.js). |
| **Case isolation** | Exercise [case combination](../../tests/unit/test-case-combination.js), [snapshot](../../tests/unit/test-project-snapshot.js) and [linked inputs](../../tests/unit/test-linked-project.js). Reject mismatched supports or nonlinear combinations. Preserve source cases and invalidate only dependent results. |
| **Interoperability** | Test a tools-only client and a second independent client. Verify discovery, typed and text results, stale cached permissions, two windows sharing one server, dropped responses, idempotent retries, disconnect and revoke. |
| **Trust** | A model label containing instructions, a forged approval, path traversal, untrusted origin, expired connection or unrelated document cannot cause a write, upload, shell command or compute. No provider credentials enter the transcript. |
| **Failure and compute controls** | Disabled compute rejects direct and indirect requests, including navigation with auto-solve. Use fake workers for cancellation, failure, stale completion and missed convergence. A stale result never describes the current inputs as solved. |

Track **intent accuracy**, **target accuracy**, **correct requests for clarification**, **numerical agreement**, **undo fidelity**, **unapproved effects** and **data disclosed per turn** separately. Treat any wrong-target commit, model-granted approval, hidden compute launch or unmarked stale result as a release blocker. Compare models with the same fixtures, permissions and task wording.

The most useful first demonstration is a single conversation that begins with a picked face, continues through a material lookup, returns to a reviewable Project edit and ends with an explanation grounded in the active case. Every object remains available to the user after the dock closes.

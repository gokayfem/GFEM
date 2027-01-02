# GFEM Assistant

The **Assistant** button in the title bar opens one resizable conversation across all 13 workspaces and the workbench subpages. It runs in two modes. Local slash commands work offline. Natural-language conversation uses an optional local [oh-my-pi](https://omp.sh/docs/sdk) companion. External MCP clients can also request tools against the same open window.

![The Project workspace with an OMP review card for a change to the force on the bore](assistant-preview.svg)

*Illustrative mockup. The current model keeps its 1,000 N force while a 1,250 N replacement awaits review. The conversation and model drawing are examples.*

## What you can do

- Ask about the visible workspace and its available settings. In Review mode the assistant can point out an exposed control on screen. It never activates an unopened tab to inspect it.
- Open [Geometry Generation](GEOMETRY.md) to design a path or triangulated surface in millimetres. Keep it visible and choose **Ask OMP** in **Review** mode. Inspect the preview, then choose **Use geometry** or **Discard** in that workspace. Geometry has its own undo history and creates no Project study or volume mesh.
- Open **Project** manually for model editing. Click a named region, support, load or tree entry, then use **+** beside the selection in the dock to attach it. The target shows the project, study number and input revision even when you visit the Material library or another tab.
- Create a scaled six-spoke rotor, bored plate, sleeve or bonded box assembly from a recipe. Add the loaded plate or bracket example. Edit supported linear static materials, named translational supports, total forces, traction and pressure. Copy or resize eligible generated bores and sleeves. Capture a case, duplicate a study and combine compatible cases.
- Inspect existing results and compare compatible cached studies. An input force preview is an expected load, not a measured reaction. Displayed settings outside Project may reflect pending edits. Verify scope, units, equilibrium and convergence before interpreting any result.

**Ask** permits reads. **Review** permits proposed edits and visual hints. The agent cannot apply an edit. For Project edits, check each target and unit in the card, then choose **Apply** or **Discard**. One accepted card makes one Project undo entry. A competing edit can expire a card. To undo, use **Project → Undo**. Effects on shared cases are real. Capture a separate case before editing shared loads. Duplicating a study alone shares the same inputs.

The assistant cannot launch a simulation, rendering, recording, export, shell command, arbitrary script, or file transfer. Some workspaces automatically run calculations when you open them.

## Recreate the rotor study

Start the [local companion](#set-up-omp) and connect OMP. In **Project**, select **Assistant → Review** and send this prompt.

> Create a six-spoke steel rotor, Ø190 mm × 24 mm deep. Clamp the hub bore. Apply a total force of −600 N in Y and +800 N in Z at the drive hole.

1. Check the preview for a fixed **Hub bore** and a single distributed total on **Drive hole**. Choose **Apply**. For the same inputs without OMP, save the [recorded Project](../../examples/omp-rotor.gfem.json) and use **Project → Open**.
2. Select **Run study**. Compare **Displacement** and **Peak von Mises**. The GIF magnifies displacement 212.7×. Use **True scale** for physical movement.
3. Ask OMP to check the applied and support force vectors against the cached result. Compare with **Results → Final resultants**.

The recording combines the viewport and conversation from a local OMP session, with captions and waiting time trimmed. The rotor recipe scales the [original Tet10 mesh](../../examples/rotor.gfem.json) in XZ by 190/152 and along Y by 24/22. It clears existing assignments before adding the requested restraints and force. The steel model uses E = 210,000 MPa and ν = 0.30.

| Linear static result | Recorded value |
| --- | ---: |
| Nodes / Tet10 elements | 3,650 / 1,661 |
| Peak displacement | 0.05986 mm |
| Peak von Mises stress | 59.33 MPa |
| Hub reaction (X, Y, Z) | ≈ (0, +600, −800) N |
| Net force magnitude | < 5 × 10⁻⁹ N |

This case omits rotation, contact and bolt preload. The force balance checks equilibrium. Peak stress still needs a mesh convergence study, especially near sharp corners and the clamp.

## Following a selection across tabs

![Three excerpts showing a pinned wall in Project, the same study in Materials and a reviewed edit in Thermal](assistant-across-tabs.svg)

*Illustrative conversation using the [bonded bracket fixture](../../examples/bracket.gfem.json). Study #2 uses case #5. Its +150 N end force and −36 N pressure contribution give +114 N along X. The 0.04 MPa pressure acts over 900 mm². These are input loads. No reaction or displacement is inferred.*

The third excerpt shows a proposed case capture followed by a pressure edit. Until you accept it, the original case stays active. Applying it selects the new case in Project, even if another workspace is visible. An input revision change clears the pins.

## Model from an image

Open **Geometry Generation** for a standalone shape or **Project** for a study. Connect an image-capable OMP model and choose **Review**. Select **+ Image**, paste into the composer or drop up to three views into the panel. Use JPEG, PNG or WebP files up to 16 MiB each. The browser converts each to JPEG with a maximum long edge of 1,600 pixels. Remove unwanted thumbnails before sending. Send shares the converted images with the configured provider through OMP. Images are outside the Project JSON. Provider and OMP retention settings apply.

Try “Build the part shown in these views using the labeled dimensions. Ask me about any missing sizes.” A reference alone also works. Include a scale, thickness, units and another view where needed. For a centered through hole, check that the proposed radius is half the labeled diameter.

In Geometry Generation, try “Approximate this silhouette with a spline and sweep a 4 mm square along it.” In Project, the assistant can propose native centered bored plates, sleeves and axis-aligned box assemblies with rectangular cuts. Check the dimensions, mesh and placeholder materials before applying. Photos may obscure depth or interior features. Ask for an explicit simplification for unsupported geometry. An image is not a dimensional verification.

## Mesh previews

Inspect a Project study or stage a change to see an interactive mesh in the conversation. Drag to rotate or use the arrow keys. Choose Iso, Top or Front to reset the view. The preview shows input geometry with straight edges between corner nodes. Highlighted faces mark named load and support groups. These snapshots stay local and do not run the solver.

## Offline commands

In a workbench session on a permitted host, open Project, open Assistant and type **/help**. The chips execute the indicated local commands. Use a complete group name as shown in the model outline. Use decimal points and global XYZ components.

| Input | Behavior |
| --- | --- |
| `/view` | Summarize controls for the current workspace. |
| `/inspect` | Read current Project study, case, named groups, assignments and supported input resultants. |
| `/bore` or `/bracket` | Stage an editable example in Project. |
| `/region Bore` or `/show Bore` | Measure a named region or highlight it in the visible study. |
| `/fix Xmin` | Stage a clamp on the named region. |
| `/force Bore 1000 0 0` | **Add** a distributed total of 1,000 N along +X. Existing loads remain. |
| `/pressure Bore 0.2` | Add 0.2 MPa applied into the material. |
| `/hole 24` | Stage an independent plate variant with a 24 mm diameter hole. |
| `/result` | Read the active study’s cached evidence without running a calculation. |

## Set up OMP

Node 24 is the repository’s usual tooling runtime. The companion requires **Bun 1.4.4 or later**. In `tools/agent`, install the pinned dependency with `bun install`. Return to the repository root.

**Already signed in to OMP?** Start the companion under the same operating system account and OMP profile. The [OMP SDK](https://omp.sh/docs/sdk) discovers existing sign-ins. OMP handles provider authentication. GFEM has no provider credential form.

For a first sign-in, open [OMP](https://omp.sh/docs/install) in a terminal, enter `/login` there and choose your subscription provider. For example, `/login openai-codex` starts ChatGPT sign-in. Complete the [provider’s sign-in flow](https://omp.sh/docs/providers) in OMP. The GFEM composer only accepts workbench commands and questions.

**Choose the provider before sending a prompt.** The companion uses isolated OMP settings and can choose a different model from your terminal. To select an exact model, set `GFEM_OMP_MODEL` to its full `provider/model` ID in the companion’s environment. The companion checks that OMP selected that ID when you connect. The following PowerShell example uses ChatGPT sign-in and the model tested with this checkout. Run it from the repository root with Bun on your path.

```powershell
$env:GFEM_OMP_MODEL = 'openai-codex/gpt-6.1-sol'
npm run assistant
```

If you leave the model unset, `npm run assistant` uses OMP’s automatic selection. The companion assembles the workbench from this checkout in memory and prints a private loopback URL. Open that exact URL in one browser window and choose **Connect OMP**. The URL fragment is removed from the address bar. Reopen the original private link after reloading. Close the companion when done to invalidate its pairing key. For a separate document window use another instance on another port via `GFEM_AGENT_PORT`.

You can also set `GFEM_OMP_THINKING` to `minimal`, `low`, `medium`, `high` or `xhigh`. Leave it unset for OMP’s default. If the selected model cannot use the requested reasoning level, the companion reports the mismatch when you connect. To use GPT-6.3 Astra with extra-high reasoning on a signed-in account that has access, run this command from the repository root in a POSIX shell.

```sh
GFEM_OMP_MODEL=openai-codex/gpt-6.3-astra GFEM_OMP_THINKING=xhigh npm run assistant
```

**Confirm the provider.** **Connect OMP** pairs the browser with the local companion and starts the OMP session. The companion resolves the model at that point, and the panel shows the provider and model above the composer. Chat stays blocked until they appear. Pressing **Send** after seeing them confirms that your message, context and requested summaries go to that provider. The session cannot switch to another model. To change it, restart the companion with a different `GFEM_OMP_MODEL`.

If OMP cannot start, the panel names the cause: a missing installation (`bun install` in `tools/agent`), an unknown `GFEM_OMP_MODEL`, no signed-in provider, missing credentials for the chosen provider, a reached usage limit or a startup that took longer than 60 seconds. The companion terminal logs only a short code for the failure. Local commands and external MCP access keep working.

If your sign-in has expired, use OMP’s `/login` again. After OMP confirms success, choose **Disconnect** and then **Connect OMP** in GFEM to start a new session. The previous failure remains in the conversation.

**Stopping and limits.** **Stop** asks OMP to end the reply. **Send** becomes available again once the companion confirms that the turn ended. Each turn is limited to five minutes and 40 tool calls. If a turn does not stop within ten seconds, the companion closes the connection. When a message is rejected or fails before any reply or tool call, its text and images return to the composer.

**Check the connection.** Open **Project**, choose **Ask** and send “Use inspect to tell me the current study name and ID.” Look for **OMP · inspect** and compare the reply with the model outline. Local commands such as `/inspect` work offline and cannot verify provider access. Leave **Allow MCP** in the workbench title bar off if present for this check.

Example prompts for the connected panel

> Inspect the active case. Explain the X force from the source loads and flag anything you cannot verify.
>
> Create a plate 80 × 50 × 6 mm with a centered 20 mm through hole. Use 32 hoop, 4 radial and 2 axial divisions. Set E to 70000 MPa and Poisson ratio to 0.3. Fix Xmin and distribute 1000 N along +X over Bore. Show the proposed changes.
>
> Copy this plate, increase the hole diameter to 24 mm and retain the total force. Compare the two loaded areas.

**Privacy** — The companion runs locally. A remote provider receives your prompts, context and requested tool results, including names, measurements and material information. No automatic connection is made by the standalone file or hosted site. The dock stores width locally. Conversation state is held in memory and is separate from project JSON. Disconnecting ends the OMP session and revokes external access. The companion deletes the session’s temporary folder when you disconnect or stop the companion. The current page’s transcript stays visible until you replace the project or leave the page. OMP and the selected provider may have separate diagnostics and retention behavior.

## External MCP clients

This optional adapter targets local **stdio** clients. It uses Node, without an OMP model call. It still needs the running workbench companion. Set a private random **GFEM_MCP_TOKEN** of 32–128 URL-safe characters in the companion environment *before* starting it. Supply the same secret through the MCP client's process environment. A trusted client can read workbench summaries and submit review requests while **Allow MCP** is enabled in the workbench title bar. This control only appears when the paired companion has a token. Leaving the checkbox off denies access. Use a different token per companion. Never commit the token or share it with a model.

Example client configuration, assuming the client passes the token through to the server process. Replace the path with the absolute path to your checkout. In external OMP this configuration can live in the trusted user MCP configuration.

```json
{
  "mcpServers": {
    "gfem": {
      "type": "stdio",
      "command": "node",
      "args": ["C:/path/to/GFEM/tools/agent/mcp.mjs"],
      "env": { "GFEM_AGENT_URL": "http://127.0.0.1:43127" }
    }
  }
}
```

Some clients filter inherited environment variables. Use their secret configuration facility to pass the token. Do not use the private browser URL as the MCP endpoint. The local relay accepts only the exact IPv4 loopback address and port.

Read `describe` then `inspect` to obtain the current document, revision and study. Use `resolve_region`, `focus`, `locate`, `find_material`, `query_result` and `compare_results` for targeted work. `propose` requires the document, base revision, a stable request ID and ordered operations. `review_status` reads the outcome. `request_compute` always reports disabled. See [the tool definitions](../../tools/agent/tools.mjs) for fields and units. The MCP adapter implements the tools-only subset with modern discovery and older initialize-based negotiation. It reports the GFEM release from `package.json` as its server version and forwards only the tools it lists. Client compatibility requires runtime verification.

## Scope and verification

Project accepts reviewed proposals from local commands, OMP and authorized MCP clients. Only OMP in Review mode can stage a Geometry Generation recipe with `stage_geometry`. External MCP clients cannot stage recipes. Other tabs expose bounded context and control highlighting. There is no arbitrary CAD editing, external document access, agent-initiated solve or live result streaming. Keyboard and pointer resize are available on desktop. Narrow screens use a sheet. Model changes invalidate cached evidence through the native Project path.

The [research and roadmap](WORKBENCH-AGENT.md) describe further capabilities. [Regression cases](../../tests/unit/test-assistant.js) cover the staged document workflow. [MCP bridge tests](../../tests/unit/test-assistant-mcp.js) run with `npm test`. After `bun install` in `tools/agent`, run `bun test ./tests/agent` from the repository root to check the [companion server](../../tests/agent/server.test.mjs) and [OMP restrictions](../../tests/agent/omp.test.mjs). These tests use a stub session and never prompt a provider. The [assistant workflow](../../.github/workflows/assistant.yml) runs them in CI. On a suitably authorized development host, also check OMP with a configured provider, two concurrent clients, a disconnected browser, provider failures, a revoked token, tab switching during a turn and a manual edit during review.

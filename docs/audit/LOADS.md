# Supports, loads and equilibrium

Scope covers the 0.9 Static Structural and Elements paths, plus the input checks added in this tree. Browser assignment findings below come from source inspection. Numerical checks ran against the JavaScript adapters and bundled Wasm. The native comparison uses the Windows brick CLI.

## Reproduced silent failures and repairs

| Input on 0.9 | Observed behavior | New guard |
|---|---|---|
| Start with `preset(1)`. Add `gravity:[0,0,-9810]`, `supports:[...]`, or `loads[0].moment:[0,0,100]` separately. | Each retained only the original 9,600 N pull and the original supports. Tip extension stayed 0.017142857 mm. | [src/models/model.js](../../src/models/model.js) rejects unknown case, shape, second material, pin and load keys with a field path. Use `weight`, `bc` and a separate couple in this dialect. |
| Set the same total force's offset to [0,10,0] mm. | Zero moment. An actual remote force there gives −96,000 N·mm about Z. Force and moment defects were only 3.21×10⁻¹¹ N and 1.84×10⁻⁹ N·mm for the unintended centered load. | Nonzero offsets require `remote`. An explicitly null bearing angle is rejected. Omission still defaults to 0°. |
| Custom flange restraint, all holes released, hole X = 0.1 mm and fixed hub, no loads. | Zero strain energy. No hole nodes received the motion. | Reject nonzero prescribed motion on an empty hole selection. Enabling one hole generates positive energy. |
| Add an all-null or rotation-only zero support to the restrained Elements Hex8 example. | Both solved unchanged with residual 2.36×10⁻¹¹. | [src/project/contract.js](../../src/project/contract.js) rejects empty prescriptions and global restraints with no active target component. Zero padding is still allowed on an otherwise active support, e.g. [0,0,0] on a plane. |

These are input interpretation defects. A small residual alone cannot establish that the intended inputs entered the equations. The new checks can reject old hand-edited files. Remove unsupported keys or translate them to the intended solver's schema.

## What is actually assigned

- **Static Structural** uses six numbered surface regions per geometry. [The picker](../../web/ui/render3.js) edits the selected load's entire region. Bearing loads are confined to link bores. Supports address regions 0 and 1. A click on a custom restraint focuses the end's component editor. [Geometry controls](../../web/ui/parts-ui.js) keep region numbers on dimension edits. Changing part loads a new preset. Released flange holes lose supports only. Loads on the hole region still cover all holes.
- [The editor](../../web/ui/controller.js) accepts up to eight signed surface loads, gravity along −Z and uniform temperature change. Type changes clear the magnitude and offset. Stored inactive fields such as a preceding bearing angle, support settings and pressure direction can persist. Only the active type determines their meaning. A constrained loaded component contributes directly to reaction. Pin travel is relative to fixed original normals. The elastic mount permits tension.
- **Elements** uses zero-based node IDs in JSON and one-based IDs in [the editor](../../web/ui/elements.js). Global or local restraints and nodal loads select unique nodes. Repeated IDs in a selection do not multiply a force. A nodal vector applies per node. A distributed force normalizes by area. Pressure and traction integrate over distinct complete exterior facets. [Remote loading](../../src/project/remote.js) requires 3D faces. Its point is absolute in mm and moment is N·mm. Static Structural instead takes centroid-relative offsets in mm and couples in N·m.
- Static Structural checks free residual and summed force and moment about the origin, with moment divided by 120 mm before comparison to a scaled 10⁻⁷ tolerance. [Elements](../../src/mechanics/elements.js) checks active and reduced residuals. It does not provide an equivalent general independent global wrench test. Equation reactions can include internal transfers. A preview of the surface loads excludes gravity and inertial response.

## Reproduction

Run from the package root. [tests/unit/test-load-contract.js](../../tests/unit/test-load-contract.js) exercises the failures above and independently computes the simultaneous reaction wrench for a clamped bar with a root load, remote pull, couple, pressure, traction, gravity and ΔT. Both Hex8 and Hex8I passed. With W = 120 × 40 × 24 × 2700 × 10⁻⁹ × 9.80665 N, the expected external force is [9500,960,−4800−W] N and the moment is [0,60(4800+W),31200] N·mm. Thermal strain contributes no external resultant.

```text
node tests/unit/test-load-contract.js
node tests/unit/check-mechanics.js
node tests/unit/test-contract.js
node tests/unit/test-remote.js
node tests/unit/test-equations.js
node tests/unit/test-load-path.js
node tests/unit/test-joint.js
node tests/unit/test-link.js
node tests/unit/test-shaft.js
node tests/unit/test-flange.js
node tests/native/test-cli.js
```

These passed locally. They cover the 64 custom bar masks, contact and bushing balance, remote force and couple, independent histories, support equations, hole release, geometry fixtures and native brick comparison. They do not establish convergence or physical validity.

## Testable next work

1. Extend the [0.10 individual applied-load ledger](../workbench/WORKBENCH.md) with per-region reactions and a time history. Independently reconstruct applied and reaction forces and moments about two origins on a mixed beam and solid with an eccentric load. Include nodal couples, gravity and reactions from rigid links. Separate internal equation transfers. For dynamics include inertia and damping. Handle axisymmetric resultants separately.
2. Report partially inactive supports by node and component, retaining compatibility with padded zeros. Test a mixed shell and solid region, a rotated basis and a node set containing only solids. Flag repeated explicit node IDs before applying a per-node load.
3. Exercise every geometry with browser selection and persistence tests. Pick the visible region, compare its IDs with the menu and exported mesh, edit dimensions and resolution, save and reopen, then switch geometry and undo. Verify hidden faces, both bores, and all 16 flange masks. Verify that a released hole still receives pressure.
4. Make load and support variants explicit in saved JSON. Test bearing-to-pressure, pin-to-clamp and displacement-to-free changes. Preserve old editor files through a versioned conversion and warn when a user supplies an inactive nondefault field.

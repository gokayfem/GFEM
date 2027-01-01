# Working with units in GFEM Mechanical 0.16

## Try it on the rotor

1. [Open the rotor](../../dist/GFEM.html#rotor) and let the study finish.
2. Set **View units** in the Project status bar to **in · lbf · psi · °F**. The displacement legend, scale bar, peak and reactions change units. Camera, physical deformation, time step and solved data stay the same.
3. Switch to **mm · kN · MPa · °C**. Select **Force · Drive hole** in the outline, then **Edit load values**. The original load has components of −0.6 and 0.8 kN in Y and Z. The editor shows the equivalents in N.
4. Use **Force unit** to change the entire vector’s input unit. Or enter `-1200 N` for Y and `1.6 kN` for Z. On the original rotor, these edits double the total force from 1 to 2 kN.
5. **Cancel** to keep the original load. To solve with the changes, choose **Apply changes** and **Run study**.

## Convert one value

Select **Units** in the top bar or find **Unit converter** with Ctrl+K. Choose a quantity, enter a value, then click a row in the table to set the target unit. **Swap** reverses the conversion. **Copy value** copies the number alone at full available precision. Match the destination field’s unit or append the unit when pasting. **Back** returns to your work.

## Enter units while modeling

A number without a suffix uses the unit beside the field. A suffix overrides it for that entry. Use a decimal point. Symbols are case-sensitive, so `mN` and `MN` are different. See the [symbol table and syntax](QUANTITIES.md) for all 21 quantities.

| Workspace | Where conversions work |
|---|---|
| Static Structural | Load magnitudes, Young’s modulus, density, temperature change, bearing angle, part dimensions, offsets, prescribed motion and pin gap |
| Project | Load and support components, moment origin, mesh lengths, translations, angles and supported scalar study settings |
| Project heat boundaries | Temperature, ambient temperature and heat flux, including histories with a separate suffix on each value |
| Project surface pressure maps | A CSV header such as `Node ID,psi` sets the default. An entry such as `16,250 kPa` overrides it for node 16. |
| Elements | Unit selectors in Conditions. Suffixes in Properties for supported moduli, section dimensions and stiffness. |
| Material library | Personal card inputs for Young’s modulus, density, conductivity and specific heat |

- A blank support component stays free. Zero holds it fixed. Changing a selector preserves this distinction.
- Absolute `68 °F` equals `20 °C`. A temperature **change** of `18 °F` equals `10 K`. Choose the corresponding quantity in the converter.
- Moment and energy have separate input rules. Use `N*m` or `lbf*ft` for torque. Joules belong to energy.
- Selecting a different input unit preserves the underlying number even if the display rounds it. Applying an edited value can invalidate dependent studies.

## What the view selector changes

The five presets cover mm/N/MPa, mm/kN/MPa, m/N/Pa, in/lbf/psi and in/kip/ksi. They apply to supported Project results, reactions, history plots, probes, contour legends, extrema, peel coordinates, scale bars and viewport PNGs. New load, support and moment-origin editors start in the selected units. The preset lasts for the current workspace session.

Study settings, mesh previews and other workspaces keep their own labeled units. Mixed residuals and some specialized quantities retain their original labels. Relative mode shapes remain dimensionless. Controls without suffix support still require numbers in the units shown.

## Files and solver compatibility

Changing the view preset does not edit, remesh or rerun a model. Structural project data use mm, N, s, tonnes and MPa. Heat inputs use their documented thermal units. Project and result JSON retain numeric values in the existing file units. The separate SI model export keeps its original scope. Do not put suffix strings in raw model or options JSON.

The conversion code runs locally in the JavaScript interface. The Blood solver binaries and their input conventions are unchanged.

# Published orthotropic inputs

[directional.json](directional.json) contains 32 elastic datasets from eleven publications. Fifteen describe fiber composites or effective honeycomb cores and 17 describe ultrasound measurements on five wood species. The wood records distinguish specimen geometry or acoustic grade. Geometry labels describe the experiment and do not designate new species or structural grades.

## Order, units and orientation

The catalog stores nine engineering constants in `props.ortho` in the order used by [Blood](../native/ortho.blood).

```
E1 E2 E3 nu12 nu23 nu13 G12 G23 G13
```

Young’s and shear moduli use MPa. The dimensionless ratio νij is minus the transverse strain along j divided by the axial strain along i under uniaxial stress along i. Reciprocal ratios follow νji = νij Ej/Ei. When the paper gives both directions, this index uses the three forward ratios directly. Averaging rounded experimental values can introduce slight discrepancies between reciprocal pairs.

The separate field `props.rho` uses tonne/mm³. Multiply kg/m³ by 10⁻¹² and g/cm³ by 10⁻⁹. For example, 1.24 g/cm³ becomes 1.24 × 10⁻⁹ tonne/mm³. Multiply GPa by 1000 to obtain MPa. Values tabulated in MPa and tonne/mm³ require no conversion.

An Elements case uses `props.orthotropic` with the nine constants followed by nine entries of a row-major rotation matrix Q. Its columns are the three orthonormal material directions in global coordinates. Choose a right-handed frame. Use identity only when material axes and global axes coincide. For timber align 1 along the grain, 2 radially across growth rings and 3 tangentially. For unidirectional plies align 1 with fibers, 2 across fibers within the ply and 3 normal to the ply. Use the stated local axes for each record. The catalog supplies no ply stacking sequence.

## Sources and limitations

- Leckey et al. (NASA NTRS 20190025948), [Simulation of guided-wave ultrasound propagation in composite laminates](https://ntrs.nasa.gov/api/citations/20190025948/downloads/20190025948.pdf?attachment=true#page=5), Table 1. Single ply. Axis 1 follows the fiber, 2 is transverse in-plane and 3 is through thickness. The reported ν23 of 0.5 is admissible in this orthotropic set.
- Ammar et al. (2021), [On the Sensing and Calibration of Residual Stresses Measurements in the Incremental Hole-Drilling Method](https://doi.org/10.3390/s21227447), Table 2. Axes 1/2/3 are longitudinal, transverse and normal to the ply. Thermal anisotropy is outside this elastic card.
- Mat Norman and Mahmud (2021), [Investigation of Natural Frequencies on Kevlar/Glass Hybrid Laminated Composite Plates Using Finite Element Simulation](https://doi.nrct.go.th/ListDoi/Download/596112?Resolve_DOI=10.14456%2Fitjemast.2021.169#page=4), Table 1. Axis 1 follows the primary ply direction. Axes 2 and 3 have equivalent transverse properties. Use individual laminae for the hybrid layup.
- AlOmari et al. (2020), [Experimental and Computational Analysis of Low-Velocity Impact on Carbon-, Glass- and Mixed-Fiber Composite Plates](https://res.mdpi.com/d_attachment/jcs/jcs-04-00148/article_deploy/jcs-04-00148.pdf#page=12), Table 7. Axis 1 is the stiff local direction. Axes 2 and 3 have equivalent transverse properties. The paper labels these plies woven but assigns unequal in-plane moduli. Verify orientation and stiffness before reuse.
- Gornet et al. (2006), [Finite Element modeling of Nomex honeycomb cores](https://cdn.techscience.cn/files/cmc/2006/v4n2/cmc.2006.004.063.pdf#page=5), Table 1. Homogenized ECA-R 4.8 core, 51 µm walls. Axes 1/2/3 follow W, L and thickness per G13 and G23 labels. Each density shares a Poisson triplet across the minimum and typical columns.

- Gök (2026), [Effect of Curvature Height on the Low-Velocity Impact Behaviour of Unidirectional T300/5208 CFRP Laminated Shell Panels: A Comparative Numerical Parametric Analysis of Intralaminar + Interlaminar and Intralaminar-Only Models](https://www.mdpi.com/2073-4360/18/11/1290), Table 2. T300/5208 uses the authors’ assumed transverse Poisson ratio and their tabulated G23. The entry excludes damage and interface parameters.
- Gad-el-Hak (2019), [Fluid–Structure Interaction for Biomimetic Design of an Innovative Lightweight Turboexpander](https://www.mdpi.com/2313-7673/4/1/27), Table 2. The prepreg row explicitly equates the two transverse moduli and the two longitudinal shear moduli. The blade edge provides the layup reference.
- Takamura et al. (2025), [Numerical Analysis on Optimal Adhesive Thickness in CFRP Single-Lap Joints Considering Material Properties](https://www.mdpi.com/1996-1944/18/11/2423), Table 1. Only the unidirectional row is used. The quasi-isotropic row is omitted because its out-of-plane axis assignment could not be independently verified.
- Bertoldo et al. (2023), [Effect of Reducing the Size and Number of Faces of Polyhedral Specimen on Wood Characterization by Ultrasound](https://www.mdpi.com/1996-1944/16/13/4870), Tables 1 and 7–9 and Equation 7. The three species each have a full-size 26-face specimen set (P26N), a reduced 26-face set (P26A) and an 18-face set (P18). Each set uses its species’ reported mean apparent density. The paper does not give separate means for each geometry.
- Dinulică et al. (2021), [Correlation between Anatomical Grading and Acoustic–Elastic Properties of Resonant Spruce Wood Used for Musical Instruments](https://www.mdpi.com/1999-4907/12/8/1122), Table 5. The four spruce grades use the published direct moduli and density. The reported radial–tangential Poisson ratios are negative. Some specific moduli differ from ratios calculated from the published means. Verify the original measurements before design use.
- Dinulica et al. (2023), [Physical and Acoustical Properties of Wavy Grain Sycamore Maple (Acer pseudoplatanus L.) Used for Musical Instruments](https://www.mdpi.com/1999-4907/14/2/197), Table 3. The maple table lists identical shear moduli across grades A–D. Some density-normalized values disagree with the corresponding direct values. The index preserves the direct MPa rows for reproducibility. Treat these entries as provisional.

The spruce, maple and AlOmari et al. records are marked provisional.

The MDPI articles and, according to its publisher's landing page, Gornet et al. are credited to their authors under the [Creative Commons Attribution license](https://creativecommons.org/licenses/by/4.0/). No Creative Commons license is recorded for Leckey et al. or for Mat Norman and Mahmud. See [article attributions](ATTRIBUTIONS.md). This selection reorders constants, converts densities and adds descriptions. Ultrasound gives dynamic stiffness estimates. Static design requires independent checks of moisture, grading, load duration and strength.

## Numerical checks

For each row, all three E values, all three G values and density were positive. For the normal compliance block S with diagonal 1/Ei and off-diagonal −νij/Ei, the Cholesky check on D S D with D = diag(√E1, √E2, √E3) gave a minimum squared pivot of 0.512416 across all rows. Blood uses a threshold of 10⁻¹⁴. Every row also produced finite stresses and tangents and positive strain energy for a mixed test strain in both identity and rotated frames through gfem_ortho in the WebAssembly build. These checks establish numerical admissibility only.

# Material data attribution

GFEM combines independent records. [Editable source cards, extraction code and notices](https://github.com/gokayfem/GFEM/tree/main/materials) accompany the application. Consult each record's source and conditions. Public vendor names identify products or examples. Trademarks belong to their owners. No endorsement or distribution of the licensed vendor databases is implied.

Every built-in record has an `author` and a `license` field. `author` names the creator or, where no individual is recorded, the publisher of the cited source. `license` holds the license that applies or, where none is recorded, a short provenance statement beginning "No license recorded". GFEM's own MIT license does not relicense third-party material data. When a record is applied in Static Structural, Elements or Particle Fluids, the saved case keeps both fields. See [software and asset notices](../notices/README.md) for the rest of GFEM.

## FreeCAD

Each record credits its author and links to its original material card at FreeCAD commit 1a873a40628015bbe432133480b8b63f060e6f46. The source bundle includes the corresponding editable cards in materials/freecad-source and the extraction code in materials/generate.py. The extracted data use normalized units, omit some fields, flag exceptions and sometimes derive Poisson's ratio from shear and Young's moduli. Each adapted card retains its own license, including ShareAlike where indicated.

**Adaptation notice.** GFEM modified the FreeCAD material cards, including those under LGPL 2.0 or later and LGPL 2.1 or later, by extracting selected fields into materials/freecad.json. This adaptation was last changed on 2027-01-02. That revision withholds derived Poisson ratios for metals outside 0.25–0.40, carries credit sentences from card descriptions into the notes, and marks cards with doubtful designations as provisional. The date of the earlier initial extraction was not recorded.

Fifteen copper cards by Joe Da Silva state that their values were imported "with permission and credit to the 'Copper Development Association' (CDA)." GFEM repeats that sentence and the card's reference in each record's note. The statement is the card author's. GFEM holds no separate permission from the CDA.

- [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [LGPL 2.0 or later](https://www.gnu.org/licenses/old-licenses/lgpl-2.0.html)
- [LGPL 2.1 or later](https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html)

The bundle includes GNU license texts in notices/. To use modified cards, edit the source, run the generator, and rebuild with node scripts/build-web.js.

The text in notices/GPL-2.0-only.txt accompanies the two LGPL texts. Section 3 of each LGPL lets a recipient apply the ordinary GNU General Public License, version 2, to a copy instead. No file in the repository and no FreeCAD card is licensed under the GPL, and GFEM has not exercised that option. The text is kept so that it remains available alongside the LGPL terms.

## Calculated properties

de Jong, M., Chen, W., Angsten, T., et al. (2015). [Charting the complete elastic properties of inorganic crystalline compounds](https://doi.org/10.1038/sdata.2015.9). The [Dryad data](https://doi.org/10.5061/dryad.h505v) were tabulated by [matminer](https://hackingmaterials.lbl.gov/matminer/dataset_summary.html#elastic-tensor-2015). GFEM derives scalar moduli and densities from this table. The [periodictable package](https://periodictable.readthedocs.io/) supplies atomic masses. The DataCite metadata for the Dryad deposit lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Bell, I. H., Wronski, J., Quoilin, S., and Lemort, V. (2014). [Pure and Pseudo-pure Fluid Thermophysical Property Evaluation and the Open-Source Thermophysical Property Library CoolProp](https://doi.org/10.1021/ie4033999). The data are fixed-state outputs of CoolProp 8.2.0. See [pure fluids](https://coolprop.org/fluid_properties/PurePseudoPure.html) and [incompressible fluids](https://coolprop.org/fluid_properties/Incompressibles.html) for fit descriptions and further citations.

## Engineering sources

Individual records link to the publication, example or datasheet used. Numerical observations from papers and documentation remain attributed to the original source. See the source bundle for collection guides and the PyAnsys MIT notices. The numerical model of a named material in a paper may differ from a vendor's own presets. Full author lists and titles for the journal articles are in [Article attributions](ATTRIBUTIONS.md).

## Reuse basis by source group

This table records what is known about each group as of 2027-01-02. "No license recorded" means the repository contains no license or permission from the rights holder. For those groups the only basis recorded is that GFEM includes a small selection of individual numerical values or names, each cited to its source, and the collection guides describe them as numerical facts. This is not a grant from the rights holder. The repository holds no review of those sites' terms of use.

| Source group | Files | Reuse basis |
| --- | --- | --- |
| FreeCAD material cards | freecad.json, freecad-source/ | The license stated on each card: LGPL 2.0 or later (110), LGPL 2.1 or later (5), CC BY 3.0 (16), CC BY 4.0 (2), CC BY-SA 4.0 (4). |
| de Jong et al. crystal data | crystals.json | CC0 1.0, per the DataCite record for the Dryad deposit. No separate terms are recorded for the matminer tabulation. |
| CoolProp fluid states | fluids.json | Values computed with CoolProp 8.2.0. The CoolProp software is MIT licensed (notice below). No separate license for computed output is recorded. Some heat transfer fluid fits describe commercial products. |
| MDPI journal articles | alloys.json, nonmetals.json, specialty.json, fea.json, most of directional.json | CC BY 4.0, as registered with Crossref for each article. |
| Gornet et al. (2006), Tech Science Press | directional.json (6 records) | CC BY 4.0 as stated on the publisher's landing page. The linked PDF prints a 2006 Tech Science Press copyright line. |
| Leckey et al., NASA NTRS 20190025948 | directional.json (1 record) | No license recorded. NASA NTRS marks the accepted manuscript "Public Use Permitted." The published version appeared in Ultrasonics (Elsevier). |
| Mat Norman and Mahmud (2021) | directional.json (2 records) | No license recorded. The article has a journal copyright notice only. |
| Supplier sheets and reference sites (AZoM, Quickparts, Xometry, ASM via MatWeb, Alliance, Lamineries Matthey, Element Six, Special Metals) | grades.json | No license recorded. A few cited values per grade. |
| Eurocode Applied summaries of EN 1992-1-1 and EN 1993-1-1 | design.json | No license recorded, from the site or from the standards bodies. A few cited design constants. |
| COMSOL 6.4 model examples | examples.json | No license recorded. Selected scalar inputs from public tutorials. |
| COMSOL 6.4 documentation | comsol.json | No license recorded. Material names and links only. |
| PyAnsys example repositories | ansys.json (28 records) | MIT licenses of ansys/example-data and ansys/pymaterials-manager, reproduced in [ANSYS.md](ANSYS.md). |
| Ansys 2026 R1 help | ansys.json (162 records) | No license recorded. Material names and links only. |
| Abaqus 2025 and 2026 documentation | abaqus.json, laws.json | No license recorded. Selected example inputs and names, read from a third-party mirror (below). |

## Mirror and weakly sourced records

**Abaqus mirror.** All records in abaqus.json and laws.json, and the Abaqus links in the collection guides, point to docs.software.vt.edu under /abaqusv2025/ and /abaqusv2026/. This is a copy of the Dassault Systèmes Abaqus documentation hosted by Virginia Tech. It is not the vendor's official documentation site. The repository does not record the terms under which that copy is hosted. The links are unchanged because equivalent official URLs have not been verified. The official documentation is published by Dassault Systèmes at help.3ds.com.

**AISI 8620.** The constants and 1.9 mm case depth for "AISI 8620 steel · 1.9 mm case" in grades.json came from an indexed excerpt of ASM sheet M862AR on asm.matweb.com. Direct retrieval of the page timed out when the record was made. The record is kept and marked provisional, so the library asks for confirmation before applying it.

## CoolProp license

The CoolProp 8.2.0 software used to compute fluids.json is distributed under this license. CoolProp itself is not bundled with GFEM.

```text
MIT License

Copyright (c) 2012-2018 Ian H. Bell and other CoolProp developers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

# Material data attribution

GFEM combines independent records. [Editable source cards, extraction code and notices](https://github.com/gokayfem/GFEM/tree/main/materials) accompany the application. Consult each record's source and conditions. Public vendor names identify products or examples. Trademarks belong to their owners. No endorsement or distribution of the licensed vendor databases is implied.

## FreeCAD

Each record credits its author and links to its original material card at FreeCAD commit 1a873a40628015bbe432133480b8b63f060e6f46. The source bundle includes the corresponding editable cards in materials/freecad-source and the extraction code in materials/generate.py. The extracted data use normalized units, omit some fields, flag exceptions and sometimes derive Poisson's ratio from shear and Young's moduli. Each adapted card retains its own license, including ShareAlike where indicated.

- [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [LGPL 2.0 or later](https://www.gnu.org/licenses/old-licenses/lgpl-2.0.html)
- [LGPL 2.1 or later](https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html)

The bundle includes GNU license texts in notices/. To use modified cards, edit the source, run the generator, and rebuild with node scripts/build-web.js.

## Calculated properties

de Jong, M., Chen, W., Angsten, T., et al. (2015). [Charting the complete elastic properties of inorganic crystalline compounds](https://doi.org/10.1038/sdata.2015.9). The [Dryad data](https://doi.org/10.5061/dryad.h505v) were tabulated by [matminer](https://hackingmaterials.lbl.gov/matminer/dataset_summary.html#elastic-tensor-2015). GFEM derives scalar moduli and densities from this table. The [periodictable package](https://periodictable.readthedocs.io/) supplies atomic masses.

Bell, I. H., Wronski, J., Quoilin, S., and Lemort, V. (2014). [Pure and Pseudo-pure Fluid Thermophysical Property Evaluation and the Open-Source Thermophysical Property Library CoolProp](https://doi.org/10.1021/ie4033999). The data are fixed-state outputs of CoolProp 8.2.0. See [pure fluids](https://coolprop.org/fluid_properties/PurePseudoPure.html) and [incompressible fluids](https://coolprop.org/fluid_properties/Incompressibles.html) for fit descriptions and further citations.

## Engineering sources

Individual records link to the publication, example or datasheet used. Numerical observations from papers and documentation remain attributed to the original source. See the source bundle for collection guides and the PyAnsys MIT notices. The numerical model of a named material in a paper may differ from a vendor's own presets.

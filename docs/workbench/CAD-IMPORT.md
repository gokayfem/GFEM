# Local STEP importer

Run `python tools/cad/gfem-cad.py` from the GFEM source folder to open the desktop importer. It uses Python 3, Tk, the separately installed Python gmsh package with OpenCASCADE and Node.js on PATH. Keep the GFEM source modules and native/gfem.wasm together. The standalone HTML alone is insufficient for CAD conversion. No web server, upload or online service is involved.

1. Choose a trusted, self-contained STEP or STP file. Select the length unit declared by the source, then enter a project name.
2. Select Tet4 or curved Tet10 and a target size. All size and tolerance entries use the selected input units. Leave healing blank unless the CAD needs repair.
3. Use **Inspect CAD** to check body volumes and face centroids and find local entity IDs. Measurements in the report use mm, mm² and mm³. Set optional local targets such as `Body_1=3, Face_5=2`. Reinspect after changing healing because entity IDs can change.
4. Choose **Preview mesh**. Check dimensions, materials by body ID and exterior groups. The preview draws projected corner triangles, including on quadratic elements. Editing inputs invalidates it.
5. Choose **Save project** and a new JSON filename in a writable local directory that supports hard links. Open GFEM and choose **Project → Open**. Inspect the mesh, assign actual material data to each body and set loads and supports before solving.

The converter accepts explicit SI millimetre, centimetre and metre STEP length declarations. The unit selector checks the declaration. OpenCASCADE converts physical geometry to millimetres. Choosing a different unit cannot rescale a mislabelled file. Re-export files with mixed, missing or conversion-based units such as inches. For example, a 1 cm edge becomes 10 mm and an input target of 0.25 cm becomes 2.5 mm.

## Command line

```sh
python tools/cad/gfem-cad.py pair.step --units mm --inspect
python tools/cad/gfem-cad.py pair.step bracket.json --units mm --element Tet10 --size 4 --local Body_1=3 --local Face_5=2 --title "Bracket study"
```

Use IDs returned by inspection. Add `--heal 0.000001` to both commands if repair at that tolerance is appropriate. The first command prints the entity map. The second creates a new project and prints a JSON summary with mm bounds, body and exterior group counts, node count and element type. Existing files are never overwritten. Temporary conversion files are cleaned up on normal completion or handled failure.

## What transfers

The launcher uses [tools/cad/assembly-mesh.py](../../tools/cad/assembly-mesh.py) for STEP import, optional healing, conformal fragmentation and tetrahedral generation. [tools/cad/cad-project.cjs](../../tools/cad/cad-project.cjs) passes the temporary ASCII MSH through GFEM's Elements reader, checks the body and exterior face mappings, prepares the solid elements and verifies that the serialized project opens through the project parser. Body_N names identify material regions and Face_N names identify exterior surfaces. The original STEP filename, Gmsh version, input unit, sizes, available labels and body volumes are summarized in part notes. Local face and edge sizing settings remain conversion inputs. Retain the source STEP and commands for future remeshing.

Shared interfaces use bonded common nodes. Detached solids need independent support. CAD joints, contact definitions and material data are outside this workflow. Geometry healing can change the part. Compare dimensions and volumes before and after repair. The [assembly mesher limits](MESH-TOOLS.md) apply, including 32 MiB STEP, 12,000 nodes and 10,000 tetrahedra. Native geometry processing may exhaust resources before post-mesh checks. Use trusted input.

Run `python tests/native/test-gfem-cad.py` for real STEP conversions, domain and no-overwrite checks. On a desktop with Tk, `python tests/native/test-gfem-cad.py --tk` additionally exercises inspection, preview, saving and draft invalidation through hidden Tk controls. Tested with Python 3.11, Tk 8.6, Gmsh 5.0.0 and Node 24.

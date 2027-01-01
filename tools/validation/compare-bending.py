"""Independent pure bending test. Run python tools/validation/compare-bending.py GFEM CCX RESULT_DIR

For nu=0, u=(-k*x*z,0,k*x*x/2) gives sigma_xx=-E*k*z, with every
other stress component zero. Thus u vanishes on the clamped face and
all four lateral faces are traction free. This is a 3D linear elasticity
solution, including at the clamp. Lengths are in mm and forces in N.
"""
import csv
import io
import json
import math
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

L, W, H, E = 120., 40., 24., 70000.
TIP = 0.1
KAPPA = 2 * TIP / L**2
MY = -E * KAPPA * W * H**3 / 12
LEVELS = (4, 8, 12, 24, 48)


def mesh(n):
    xyz = [(L*i/n, (j-1)*W/2, (k-1)*H/2)
           for i in range(n+1) for j in range(3) for k in range(3)]
    cells = []
    for i in range(n):
        for j in range(2):
            for k in range(2):
                a = 9*i + 3*j + k
                cells.append([a, a+9, a+3, a+12, a+1, a+10, a+4, a+13])
    # Product of exact integrals of the end-face hat functions:
    # integral N_j(y) dy times integral N_k(z) z dz.
    fx = [0.]*(9*n) + [-E*KAPPA*wy*mz for wy in (W/4, W/2, W/4)
                        for mz in (-H**2/12, 0., H**2/12)]
    return xyz, cells, fx


def gfem_case(exe, root, kind, xyz, cells, fx):
    deck = [kind, f'{len(xyz)} {len(cells)}']
    deck += [' '.join(map(str, p)) for p in xyz]
    deck += [' '.join(map(str, cell)) + f' {E} 0 0 0' for cell in cells]
    for i, f in enumerate(fx):
        deck.extend(f'{int(i<9)} 0 {v:.16g}' for v in (f, 0., 0.))
    (root/'bend.gfem').write_text('\n'.join(deck)+'\n', encoding='ascii')
    p = subprocess.run([exe, 'bend.gfem'], cwd=root, capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(p.stderr)
    rows = list(csv.DictReader(io.StringIO(p.stdout)))
    if [int(r['node']) for r in rows] != list(range(len(xyz))):
        raise RuntimeError('Incomplete GFEM displacement output')
    def read(prefix, records):
        return [[float(row[prefix+d]) for d in 'xyz'] for row in records]
    return read('u', rows), read('r', rows[:9])


def ccx_case(exe, root, kind, xyz, cells, fx):
    order = (0, 1, 3, 2, 4, 5, 7, 6)
    deck = ['*HEADING', 'Rectangular beam in pure bending', '*NODE,NSET=NALL']
    deck += [f'{i+1},{x},{y},{z}' for i, (x, y, z) in enumerate(xyz)]
    deck += ['*ELEMENT,TYPE='+kind+',ELSET=SOLID']
    deck += [str(i+1)+','+','.join(str(cell[j]+1) for j in order)
             for i, cell in enumerate(cells)]
    deck += ['*NSET,NSET=ROOT,GENERATE', '1,9,1', '*MATERIAL,NAME=TEST',
             '*ELASTIC', f'{E},0.', '*SOLID SECTION,ELSET=SOLID,MATERIAL=TEST',
             '*BOUNDARY', 'ROOT,1,3', '*STEP', '*STATIC,SOLVER=SPOOLES', '*CLOAD']
    deck += [f'{i+1},1,{v:.16g}' for i, v in enumerate(fx) if v]
    deck += ['*NODE PRINT,NSET=NALL', 'U', '*NODE PRINT,NSET=ROOT', 'RF', '*END STEP']
    name = kind.lower()
    (root/(name+'.inp')).write_text('\n'.join(deck)+'\n', encoding='ascii')
    p = subprocess.run([exe, '-i', name], cwd=root, capture_output=True, text=True,
                       env={**os.environ, 'OMP_NUM_THREADS':'1'})
    if p.returncode or '*ERROR' in p.stdout:
        raise RuntimeError(p.stdout + p.stderr)
    u, r = {}, {}
    table = None
    for line in (root/(name+'.dat')).read_text().splitlines():
        words = line.split()
        if not words:
            continue
        if words[0] == 'displacements':
            table = u
        elif words[0] == 'forces':
            table = r
        elif len(words) == 4 and words[0].isdigit() and table is not None:
            table[int(words[0])-1] = list(map(float, words[1:]))
    return [u[i] for i in range(len(xyz))], [r[i] for i in range(9)]


def resultant(xyz, forces):
    f = [math.fsum(row[i] for row in forces) for i in range(3)]
    t = [math.fsum(p[j]*q[k]-p[k]*q[j] for p, q in zip(xyz, forces))
         for j, k in ((1,2), (2,0), (0,1))]
    return f, t


def max_diff(u, v):
    return max(math.dist(a, b) for a, b in zip(u, v))


def compare(gfem, ccx, root, n):
    xyz, cells, fx = mesh(n)
    applied, moment = resultant(xyz, [(f, 0, 0) for f in fx])
    if math.hypot(*applied) > 1e-8 or math.dist(moment, (0, MY, 0)) > 1e-8:
        raise ValueError('Incorrect pure bending load')
    exact = [(-KAPPA*x*z, 0, KAPPA*x*x/2) for x, y, z in xyz]
    row = dict(nx=n, cells=len(cells), nodes=len(xyz),
               applied_N=applied, applied_moment_N_mm=moment)
    runs = {'gfem': gfem_case(gfem, root, 'GFEM1', xyz, cells, fx),
            'gfem_i': gfem_case(gfem, root, 'GFEM1I', xyz, cells, fx)}
    for kind in ('C3D8', 'C3D8I'):
        runs[kind.lower()] = ccx_case(ccx, root, kind, xyz, cells, fx)
    for key, (u, r) in runs.items():
        if not all(math.isfinite(x) for values in (u,r) for v in values for x in v):
            raise ValueError(f'{key} returned a nonfinite solution')
        tip = u[9*n+4][2]
        force, moment = resultant(xyz[:9], r)
        # CCX prints about seven significant digits in the .dat output.
        if math.hypot(*force) > 1e-6*abs(MY)/H or math.dist(moment, (0,-MY,0)) > 1e-6*abs(MY):
            raise ValueError(f'{key} failed reaction balance: {force}, {moment}')
        row[key] = dict(tip_uz_mm=tip, tip_error_pct=100*(tip/TIP-1),
                        max_nodal_error_mm=max_diff(u,exact),
                        reaction_N=force, reaction_moment_N_mm=moment)
    gap = max_diff(runs['gfem'][0], runs['c3d8'][0])
    row['max_gfem_c3d8_nodal_gap_mm'] = gap
    if gap > TIP*1e-6:
        raise ValueError(f'GFEM and C3D8 displacements differ by {gap} mm')
    # Interpolating the nodal solution produces gamma_xz=k*(x_mid-x).
    # The shear/bending energy ratio is (G/E)*(dx/H)^2, with G=E/2.
    # For these TWO equal layers in z the extra end forces are proportional
    # to the specified ones: both vary as [1,0,-1] across the height.
    # Interior face contributions cancel and the mean shear in each cell
    # is zero. Hence a scalar reduction of the exact displacements solves
    # the fully integrated discrete system on this particular mesh.
    factor = 1 / (1 + .5*(L/n/H)**2)
    row['predicted_hex8_tip_uz_mm'] = factor * TIP
    discrete = [[factor*x for x in v] for v in exact]
    row['max_gfem_discrete_gap_mm'] = max_diff(runs['gfem'][0],discrete)
    if row['max_gfem_discrete_gap_mm'] > TIP*1e-8:
        raise ValueError('GFEM differs from the predicted fully integrated Hex8 solution')
    if row['c3d8i']['max_nodal_error_mm'] > TIP*1e-6:
        raise ValueError('C3D8I failed the exact pure bending test')
    if row['gfem_i']['max_nodal_error_mm'] > TIP*1e-8:
        raise ValueError('GFEM Hex8I failed the exact pure bending test')
    gap = max_diff(runs['gfem_i'][0], runs['c3d8i'][0])
    row['max_gfem_i_c3d8i_nodal_gap_mm'] = gap
    if gap > TIP*1e-6:
        raise ValueError(f'GFEM Hex8I and C3D8I displacements differ by {gap} mm')
    return row


def main():
    if len(sys.argv) != 4:
        raise SystemExit('Usage: python tools/validation/compare-bending.py GFEM CCX RESULT_DIR')
    gfem, ccx, out = (Path(x).resolve() for x in sys.argv[1:])
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    print(' nx     Hex8 error %   C3D8 error %  Hex8I error %  C3D8I error %   nodal gaps (mm)')
    for n in LEVELS:
        with TemporaryDirectory(dir=out) as tmp:
            row = compare(gfem, ccx, Path(tmp), n)
        rows.append(row)
        print(f'{n:3d}', *(f"{row[k]['tip_error_pct']:14.6g}" for k in ('gfem','c3d8','gfem_i','c3d8i')),
              f"{row['max_gfem_c3d8_nodal_gap_mm']:10.4g}",
              f"{row['max_gfem_i_c3d8i_nodal_gap_mm']:10.4g}")
    results = dict(length_mm=L, width_mm=W, height_mm=H, E_MPa=E, nu=0,
                   curvature_per_mm=KAPPA, exact_tip_uz_mm=TIP, exact_My_N_mm=MY,
                   ny=2, nz=2, rows=rows)
    (out/'bending.json').write_text(json.dumps(results,indent=2,allow_nan=False)+'\n')


if __name__ == '__main__':
    main()

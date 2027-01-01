"""Rebuild the open numerical subsets from the inputs in LIBRARY.md."""
import json, math, re, sys, shutil, gzip, hashlib
from pathlib import Path
from urllib.parse import quote

root=Path(__file__).resolve().parent
def save(key,rows):
    (root/(key+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=1,allow_nan=False)+'\n',encoding='utf8')
    print(key,len(rows))

def norm(x):
    return float('%.10g'%x)

def credit(g):
    # Carry attribution sentences from the card description verbatim.
    text=' '.join(str(g.get('Description','')).split())
    kept=[s for s in re.split(r'(?<=[.!?])\s+',text) if re.search(r'\b(credit|permission|courtesy|copyright)\b|©',s,re.I)]
    if not kept:return ''
    ref=' '.join(str(g[k]) for k in ('ReferenceSource','SourceURL') if g.get(k))
    return ' Source card credit: '+' '.join(kept)+(' Reference: '+ref if ref else '')

def cards():
    import yaml
    sub='src/Mod/Material/Resources/Materials/'
    url='https://github.com/FreeCAD/FreeCAD/blob/1a873a40628015bbe432133480b8b63f060e6f46/'+sub
    originals=root/'freecad-source'
    path=Path(sys.argv[2])/sub if len(sys.argv)>2 else originals
    rows=[]
    for f in sorted(path.rglob('*.FCMat'), key=lambda x:x.as_posix()):
        if b'YoungsModulus:' not in f.read_bytes():continue
        d=yaml.safe_load(f.read_bytes())
        g=d['General']
        name=g['Name']
        a={k:v for m in d['Models'].values() for k,v in m.items()}
        p={}
        for key,field,factors in [
          ('E','YoungsModulus',{'MPa':1,'GPa':1000}),
          ('nu','PoissonRatio',{'':1}),('rho','Density',{'kg/m^3':1e-12}),
          ('alpha','ThermalExpansionCoefficient',{'µm/m/K':1,'m/m/K':1e6,'1/K':1e6}),
          ('cp','SpecificHeat',{'J/kg/K':1,'kJ/kg/K':1000}),
          ('k','ThermalConductivity',{'W/m/K':1}),('yield','YieldStrength',{'MPa':1}),
          ('uts','UltimateTensileStrength',{'MPa':1})]:
            n,_,u=str(a.get(field,'')).strip().partition(' ')
            if n and u in factors:
                x=norm(float(n.replace(',','.'))*factors[u])
                if x>0 or key in ['nu','alpha']:p[key]=x
        derived=''
        if 'nu' not in p and a.get('ShearModulus') and p.get('E'):
            val,un=a['ShearModulus'].split()
            G=float(val)*{'MPa':1,'GPa':1000}[un]
            if G>0:
                nu=norm(p['E']/(2*G)-1)
                if 'Metal' in f.relative_to(path).parts and not 0.25<=nu<=0.40:
                    derived=' Poisson ratio %.3f derived from E and G withheld because it lies outside the plausible 0.25–0.40 range for metals.'%nu
                else:
                    p['nu']=nu
                    derived=' Poisson ratio derived from E and G assuming isotropy.'
        if 'nu' in p and not -1<p['nu']<0.5:
            del p['nu']
            derived=' No stable isotropic Poisson ratio available.'
        if name in ('Graphite','Wood'):
            del p['E']
            derived=' Modulus withheld pending unit or material direction verification.'
        if p.get('yield',0)>p.get('uts',float('inf')):
            del p['yield'],p['uts']
            derived+=' Both strengths withheld because the source lists yield above ultimate.'
        caution=''
        if 'not named in source' in str(g.get('Description','')):
            caution='The source card says this alloy is not named in its reference and the designation is only the closest match.'
        if name in ('S235JO','S275JO','S335JO','S335JR','S335N'):
            # Keep exact source spelling. Do not infer another grade.
            caution='The source designation conflicts with the material number. Only common elastic constants remain.'
            derived+=' Verify designation. The source spelling conflicts with the material number. Common elastic constants only.'
            p.pop('yield',None)
            p.pop('uts',None)
        r=f.relative_to(path)
        dst=originals/r
        if path!=originals:
            dst.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(f,dst)
        code=' '.join(str(a.get(k,'')) for k in ('StandardCode','MaterialNumber')).strip()
        rows.append(dict(name=name,group=r.parts[-2],source=url+quote(r.as_posix()),
             note=(code+' · ' if code else '')+'Single isotropic FreeCAD card. Check grade and service conditions. Strength values are for reference only.'+derived+credit(g),
             author=g.get('Author','FreeCAD'),license=g['License'],props=p))
        if caution:rows[-1].update(status='provisional',caution=caution)
    save('freecad',rows)

def crystals():
    import periodictable as pt
    import numpy as np
    f=Path(sys.argv[2])
    if hashlib.sha256(f.read_bytes()).hexdigest()!='8c3b342f75da7e7baa1b769b59554485fd647f4cb1da9318d0d1ba3b3b838183':
        raise ValueError('Unexpected elastic_tensor_2015 archive.')
    table=json.load(gzip.open(f))
    rows=[]
    for values in table['data']:
        d=dict(zip(table['columns'],values))
        K,G=d['K_VRH'],d['G_VRH']
        C=np.asarray(d['elastic_tensor']['data'])
        if min(K,G,d['K_Reuss'],d['G_Reuss'],np.linalg.eigvalsh((C+C.T)*.5)[0])<=0:continue
        mass=sum(getattr(pt,sp['element']).mass*sp['occu'] for s in d['structure']['sites'] for sp in s['species'])
        p=dict(E=norm(9000*K*G/(3*K+G)),nu=norm((3*K-2*G)/(6*K+2*G)),
               rho=norm(mass*1.66053906892e-9/d['volume']))
        elems={sp['element'] for s in d['structure']['sites'] for sp in s['species']}
        element=getattr(pt,next(iter(elems))).name.title()+' / ' if len(elems)==1 else ''
        rows.append(dict(name=element+d['formula']+' · '+d['material_id'],group='Calculated crystal aggregate',
           source='https://doi.org/10.5061/dryad.h505v',
           note='de Jong et al. (2015) · space group '+str(d['space_group'])+'. DFT estimate at 0 K. Isotropic polycrystal from Hill bulk and shear moduli. Density from cell mass and volume. Single-crystal directionality is lost.',
           author='de Jong et al. (2015)',license='CC0 1.0',props=p))
    save('crystals',rows)

def fluids():
    import CoolProp.CoolProp as C
    rows=[]
    credit=dict(author='CoolProp (Bell et al. 2014)',license='Computed output of MIT-licensed CoolProp')
    for name in sorted(C.FluidsList()):
        for t in [20,5,40,60,80]:
            args=('T',273.15+t,'P',101325,name)
            if not C.PropsSI('Tmin',name)<=args[1]<=C.PropsSI('Tmax',name):continue
            phase=C.PhaseSI(*args)
            if phase not in ('liquid','gas','supercritical_gas') or t!=20 and phase!='liquid':continue
            p={}
            for k,field in dict(rho='D',mu='V',sound='A',cp='C',k='L').items():
                try:x=C.PropsSI(field,*args)
                except ValueError:continue
                if math.isfinite(x) and x>0:p[k]=norm(x*1e-12 if k=='rho' else x)
            if not p.get('rho') or (t!=20 and 'mu' not in p):continue
            if 'mu' in p:p['visc']=norm(p['mu']/(p['rho']*1e12))
            fluid=phase=='liquid'
            rows.append(dict(name=name+' · '+str(t)+' °C',group='Liquids' if fluid else 'Gases',
                phase=phase,source='https://coolprop.org/fluid_properties/PurePseudoPure.html',
                note='CoolProp '+C.get_global_param_string('version')+' HEOS · '+phase.replace('_',' ')+' · '+str(t)+' °C, 101325 Pa. Constant state. Acoustic speed is for reference only.',**credit,props=p))
    # Additional incompressible engineering fluids. Mass fractions only.
    products={'DSF':'Dynalene SF','DowJ':'Dowtherm J','DowQ':'Dowtherm Q',
        'PMS1':'Baysilone KT3 (silicone oil)','HFE':'Novec HFE-7100',
        'XLT':'Syltherm XLT','S800':'Syltherm 800','PHE':'Paratherm HE',
        'T66':'Therminol 66','T72':'Therminol 72','TVP1':'Therminol VP-1',
        'TCO':'Citrus oil terpene (d-limonene)'}
    for key,name in [('MEG','Ethylene glycol'),('MPG','Propylene glycol'),('MGL','Glycerol'),
                     ('MNA','Sodium chloride'),('MCA','Calcium chloride'),('MKA','Potassium acetate'),
                     ('MMG','Magnesium chloride'),('MEA','Ethanol')]:
        for x in ([20,30,50] if key in ('MEG','MPG','MGL','MEA') else [10,20]):
            products[f'{key}-{x}%']=f'{name} · {x} wt% aqueous'
    for code,name in products.items():
        for t in [20,5,40]:
            p={}
            try:
                for k,field in dict(rho='D',mu='V',cp='C',k='L').items():
                    x=C.PropsSI(field,'T',273.15+t,'P',101325,'INCOMP::'+code)
                    if math.isfinite(x) and x>0:p[k]=norm(x*1e-12 if k=='rho' else x)
            except ValueError:continue
            if 'mu' not in p or 'rho' not in p:continue
            p['visc']=norm(p['mu']/(p['rho']*1e12))
            rows.append(dict(name=name+' · '+str(t)+' °C',group='Heat transfer fluids',phase='liquid',
                source='https://coolprop.org/fluid_properties/Incompressibles.html',
                note='CoolProp '+C.get_global_param_string('version')+' · INCOMP::'+code+' · '+str(t)+' °C, 101325 Pa. Constant liquid state.',**credit,props=p))
    save('fluids',rows)

if __name__=='__main__':
    {'cards':cards,'fluids':fluids,'crystals':crystals}[sys.argv[1]]()

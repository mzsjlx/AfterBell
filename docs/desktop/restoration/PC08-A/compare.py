"""Reconcile the PC01–07 sign-off records against a separate full run.
The ten reused views are copied only from this run. Never fill a gap from the sign-off tree.
Python 3, Pillow and NumPy. Run from the project root after all PC browser flows.
"""
from pathlib import Path
import csv, hashlib, shutil, sys
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parent
base = out.parents[3]/'output/playwright/pc-restoration'
run = base/'PC08-A/run'
draft = '--partial' in sys.argv
rows = []
missing = []
aliases = {}
for theme in ('sunny','opal'):
    for dest,name,origin,view in [
        ('PC07-A','pace','PC05-B','empty'),
        ('PC06-D','stale','PC06-C','stale'),
        *(('PC07-A',key,'PC05-C',key) for key in ('review','conflict','retry'))
    ]:
        source = Path(origin,'shots',theme+'-'+view+'.png')
        target = Path(dest,'shots',theme+'-'+name+'.png')
        aliases[target] = source.as_posix()
        if (run/source).is_file():
            (run/target).parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(run/source, run/target)

def pixels(f):
    with Image.open(f) as im:
        return np.array(im.convert('RGB'),dtype=np.uint8)
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()

for shotlist in sorted(out.parent.glob('PC*/captures.csv')):
    if shotlist.parent.name in ('PC01','PC08-A'):
        continue
    with shotlist.open(encoding='utf-8-sig') as stream:
        for ref in csv.DictReader(stream):
            key = Path(shotlist.parent.name,ref['路径'])
            if not (run/key).exists():
                missing.append(key.as_posix())
                continue
            left, right = base/key, run/key
            old = digest(left)
            if old!=ref['SHA-256'].lower():
                raise ValueError('基线已变动 '+str(key))
            new = digest(right)
            ratio = area = 0
            if old!=new:
                a,b = pixels(left),pixels(right)
                if a.shape!=b.shape:
                    raise ValueError('视口变化 '+str(key))
                # Fractions over all pixels, and over the leftmost 15% for navigation checks.
                diff = np.maximum(a,b)-np.minimum(a,b)
                mask = np.any(diff>20,axis=2)
                ratio,area = mask.mean(),mask[:,:int(mask.shape[1]*.15)].mean()
            rows.append([key.as_posix(),aliases.get(key,''),int(old==new),round(ratio*100,4),round(area*100,4),old,new])
print('checked',len(rows),'missing',len(missing),'identical',sum(r[2] for r in rows))
print('top deltas',[(r[0],r[3]) for r in sorted(rows,key=lambda x:-x[3])[:15]])
if not draft and (len(rows)!=1048 or missing):
    raise RuntimeError(missing[:8])
path = base/'PC08-A/partial.csv' if draft else out/'diff.csv'
with path.open('w',encoding='utf-8-sig',newline='') as stream:
    w=csv.writer(stream,lineterminator='\n')
    w.writerow(['组与相对路径','复用自本轮实拍','文件完全相同','差异像素百分比（任一颜色通道差值大于20）','左侧15%区域内差异百分比','阶段实拍 SHA-256','复核实拍 SHA-256'])
    w.writerows(rows)

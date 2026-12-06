"""Downsample the precomputed collision-lab presets for the static app.

    python3 tests/reference/make_collisionlab_data.py <data/collisionlab.json of the earlier stand-alone app>

The presets were computed by qontic_gas/collisionlab.py (two-body split-operator run, 61 frames). For GitHub Pages the
app keeps every third frame (0, 3, …, 60: the first and last frames are kept) and rounds the float lists to 4
significant digits; the images stay uint8 exactly as computed. Conservation, equivariance and the summary numbers are
copied unchanged; the probability-current fields (jx, jy) are left out. Output: apps/comparative/gas-decoherence/data/collisionlab.json (≈ 3 MB instead of 9 MB).
"""
import base64, json, sys
from pathlib import Path
import numpy as np

STEP = 3
DROP = {'jx', 'jy', 'jgrid'}   # probability-current arrows: not drawn by the app's collision-lab card
OUT = Path(__file__).resolve().parents[2] / 'apps/comparative/gas-decoherence/data/collisionlab.json'


def rnd(v):
    if isinstance(v, float):
        return float(f'{v:.4g}')
    if isinstance(v, list):
        return [rnd(x) for x in v]
    return v


def main(src):
    data = json.loads(Path(src).read_text())
    out = {}
    for name, d in data.items():
        nf = len(d['t']); keep = list(range(0, nf, STEP))
        if keep[-1] != nf - 1:
            keep.append(nf - 1)
        p = {}
        for k, v in d.items():
            if k in DROP:
                continue
            if isinstance(v, dict) and 'shape' in v and 'amp' in v and v['shape'][0] == nf:
                a = np.frombuffer(base64.b64decode(v['amp']), dtype=np.uint8).reshape(v['shape'])[keep]
                p[k] = {**v, 'shape': list(a.shape), 'amp': base64.b64encode(a.tobytes()).decode('ascii')}
            elif isinstance(v, list) and len(v) == nf:
                p[k] = rnd([v[i] for i in keep])
            else:
                p[k] = rnd(v) if k not in ('params', 'conservation', 'equivariance', 'quality') else v
        p['downsampled'] = {'frames_kept': keep, 'of': nf, 'note': 'every third frame; float lists rounded to 4 significant digits; current fields jx, jy omitted'}
        out[name] = p
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(',', ':')))
    print(f'wrote {OUT.name}: {OUT.stat().st_size / 1e6:.2f} MB from {Path(src).stat().st_size / 1e6:.2f} MB')


if __name__ == '__main__':
    main(sys.argv[1])

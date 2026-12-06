"""Runs the checks of the engine and the server without pytest.
    python check.py          the fast checks (about a minute)
    python check.py --all    also the slow ones (statistics, convergence, two-body model; several minutes)
"""
import sys, time, traceback, importlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent / 'tests'))

ALL = '--all' in sys.argv
failed = skipped = 0
t0 = time.time()
for mod in ('test_physics',):
    m = importlib.import_module(mod)
    for name in [n for n in dir(m) if n.startswith('test_')]:
        f = getattr(m, name)
        is_slow = getattr(f, 'slow', False) or any(getattr(mk, 'name', '') == 'slow' for mk in getattr(f, 'pytestmark', []))
        if is_slow and not ALL:
            skipped += 1
            continue
        t = time.time()
        try:
            f()
            print(f'  ok    {name}  ({time.time() - t:.1f} s)', flush=True)
        except Exception:
            failed += 1
            print(f'  FAIL  {name}', flush=True)
            traceback.print_exc()
print(f'{"all checks passed" if not failed else f"{failed} check(s) failed"} in {time.time() - t0:.0f} s'
      + (f' ({skipped} slow checks skipped; run  python check.py --all  for them)' if skipped else ''))
sys.exit(1 if failed else 0)

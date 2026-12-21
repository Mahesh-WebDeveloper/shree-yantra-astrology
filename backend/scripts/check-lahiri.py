# Development audit only. Install pyswisseph separately and run with Python.
import datetime
import json
import pathlib
import subprocess
import swisseph as swe

swe.set_sid_mode(swe.SIDM_LAHIRI)
flags = swe.FLG_MOSEPH | swe.FLG_SIDEREAL
cities = [(28.6139, 77.209), (19.076, 72.8777), (12.9716, 77.5946), (26.2389, 73.0243)]
dates = [datetime.datetime(1950, 1, 1, tzinfo=datetime.timezone.utc)
         + datetime.timedelta(seconds=i * 73789 * 86.4) for i in range(500)]
samples = [[round(d.timestamp() * 1000), *cities[i % 4]] for i, d in enumerate(dates)]
script = """
const e = require('./src/utils/localEphemeris');
const names = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Rahu'];
for (const [ms,lat,lng] of JSON.parse(require('fs').readFileSync(0,'utf8'))) {
  const d = new Date(ms);
  console.log(JSON.stringify([...names.map(n => e.localPlanet(n,d).nirayanaLongitude),
    e.localAscendant(d,lat,lng).longitude]));
}
"""
rows = subprocess.check_output(['node', '-e', script], input=json.dumps(samples).encode(),
                               cwd=pathlib.Path(__file__).resolve().parents[1]).splitlines()
assert len(rows) == len(samples)
errors = []
mismatches = dict.fromkeys([12, 27, 108], 0)
for (ms, lat, lng), row in zip(samples, rows):
    jd = 2440587.5 + ms / 86400000
    positions = [swe.calc_ut(jd, p, flags)[0][0] for p in [*range(7), swe.MEAN_NODE]]
    positions.append(swe.houses_ex(jd, lat, lng, b'P', swe.FLG_SIDEREAL)[1][0])
    actual = json.loads(row)
    assert len(actual) == len(positions)
    for a, b in zip(actual, positions):
        errors.append(abs((a - b + 180) % 360 - 180) * 60)
        for n in mismatches:
            mismatches[n] += int(a * n / 360) != int(b * n / 360)
print(swe.version, len(errors), 'positions, max arcminutes', max(errors), 'mismatches', mismatches)
# Regression thresholds for this fixed grid, not universal accuracy guarantees.
if max(errors) > 0.35 or any(mismatches.values()):
    raise SystemExit('Lahiri regression detected')

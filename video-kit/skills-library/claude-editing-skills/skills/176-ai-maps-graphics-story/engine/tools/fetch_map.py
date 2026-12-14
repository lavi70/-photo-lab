"""fetch_map.py [--hires TILES --region lon0,lon1,lat0,lat1]: download the public-domain map data into data/ and build Mercator basemaps.

data/countries-50m.json  country shapes (world-atlas 2.0.2 on npm, ISC licence, made from Natural Earth: public domain)
data/d3.min.js, data/topojson-client.min.js  (d3 7.9.0 ISC, topojson-client 3.1.0 ISC), data/fonts/ Inter (SIL OFL)
data/base.jpg            whole world, Mercator, 8192 x 8192 (NASA Blue Marble Next Generation, July 2004, topography + bathymetry: public domain)
data/hires-<name>.jpg    optional sharper layer for one region, from the 21600 x 21600 NASA tiles (A1..D2: A=180W-90W, B=90W-0, C=0-90E, D=90E-180E;
                         1 = north of the equator, 2 = south). Example for Europe: --hires B1,C1 --region -32,70,25,75 --name europe
data/layers.json         the list of layers with their place on the map (the renderer picks the sharpest one on screen)
Run with the engine venv (numpy, pillow). The big NASA tiles are downloaded to a temporary folder and deleted afterwards."""
import argparse, json, math, os, shutil, subprocess, sys, tempfile, urllib.request
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'data'); os.makedirs(DATA, exist_ok=True)
NASA = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x'
NPM = {'world-atlas-2.0.2': ['countries-50m.json'], 'd3-7.9.0': ['dist/d3.min.js'], 'topojson-client-3.1.0': ['dist/topojson-client.min.js']}
LATMAX = 85.0511287798

def get(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 0: return out
    print('download', url.split('/')[-1]); subprocess.run(['curl', '-sL', '--retry', '4', '-C', '-', '-o', out, url], check=True); return out

def merc_y(lat):  # 0 at the top (85.05N) .. 1 at the bottom
    return (1 - np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)) / np.pi) / 2

def grade(a):  # Blue Marble -> the brighter, teal-ocean satellite look of map shorts
    a = a.astype(np.float32) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    water = np.clip((b - np.maximum(r, g)) * 6 - .15, 0, 1)[..., None]        # oceans are blue-dominant; lakes stay dark
    lum = (r * .3 + g * .59 + b * .11)[..., None]
    land = a ** .72; land = lum ** .72 + (land - lum ** .72) * 1.18           # lift shadows, a little more colour
    land = land * np.array([1.07, 1.03, .92]) + .02                           # warmer
    depth = np.clip(b * 1.6, 0, 1)[..., None]                                 # bright blue = shallow
    sea = np.array([.08, .22, .27]) + depth * np.array([.05, .17, .17]) + np.clip(g - .3, 0, 1)[..., None] * np.array([.15, .35, .3])
    out = land * (1 - water) + sea * water
    return (np.clip(out, 0, 1) * 255).astype(np.uint8)

def to_mercator(src, lon0, lon1, lat0, lat1, ppd, out):
    """src: equirectangular image covering lon0..lon1, lat1 (top)..lat0 (bottom); ppd = output pixels per degree of longitude."""
    w = int(round((lon1 - lon0) * ppd)); unit = 360 * ppd               # unit = width of the whole world in px at this scale
    y0, y1 = merc_y(min(lat1, LATMAX)), merc_y(max(lat0, -LATMAX)); h = int(round((y1 - y0) * unit))
    ys = y0 + (np.arange(h) + .5) / unit; lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * ys))))
    sh, sw = src.shape[:2]; rows = np.clip(((lat1 - lat) / (lat1 - lat0) * sh).astype(int), 0, sh - 1)
    cols = np.clip(((np.arange(w) + .5) / w * sw).astype(int), 0, sw - 1)
    img = np.empty((h, w, 3), np.uint8)
    for i in range(0, h, 256): img[i:i + 256] = grade(src[rows[i:i + 256]][:, cols])   # in strips: keeps memory low
    Image.fromarray(img).save(out, quality=90); del img
    return {'x0': (lon0 + 180) / 360, 'x1': (lon1 + 180) / 360, 'y0': float(y0), 'y1': float(y1), 'w': w, 'h': h}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--hires'); ap.add_argument('--region'); ap.add_argument('--name', default='region'); ap.add_argument('--ppd', type=float, default=60)
    a = ap.parse_args(); tmp = tempfile.mkdtemp(prefix='mapdata-')
    try:
        for pkg, files in NPM.items():
            if all(os.path.exists(os.path.join(DATA, os.path.basename(f))) for f in files): continue
            name, ver = pkg.rsplit('-', 1); tgz = get(f'https://registry.npmjs.org/{name}/-/{pkg}.tgz', os.path.join(tmp, pkg + '.tgz'))
            subprocess.run(['tar', 'xzf', tgz, '-C', tmp], check=True)
            for f in files: shutil.copy(os.path.join(tmp, 'package', f), DATA)
            shutil.rmtree(os.path.join(tmp, 'package'))
        fonts = os.path.join(DATA, 'fonts'); os.makedirs(fonts, exist_ok=True)   # Inter (SIL Open Font License), for labels and captions
        if not os.path.exists(os.path.join(fonts, 'inter-latin-800-normal.woff2')):
            tgz = get('https://registry.npmjs.org/@fontsource/inter/-/inter-5.3.2.tgz', os.path.join(tmp, 'inter.tgz')); subprocess.run(['tar', 'xzf', tgz, '-C', tmp], check=True)
            for w in (600, 700, 800): shutil.copy(os.path.join(tmp, 'package', 'files', f'inter-latin-{w}-normal.woff2'), fonts)
            shutil.copy(os.path.join(tmp, 'package', 'LICENSE'), os.path.join(fonts, 'OFL.txt')); shutil.rmtree(os.path.join(tmp, 'package'))
        lj = os.path.join(DATA, 'layers.json'); layers = json.load(open(lj)) if os.path.exists(lj) else {}
        if 'base' not in layers or not os.path.exists(os.path.join(DATA, 'base.jpg')):
            src = np.asarray(Image.open(get(NASA + '5400x2700.jpg', os.path.join(tmp, 'bm.jpg'))).convert('RGB'))
            layers['base'] = {**to_mercator(src, -180, 180, -90, 90, 8192 / 360, os.path.join(DATA, 'base.jpg')), 'file': 'base.jpg'}
        if a.hires:
            lon0, lon1, lat0, lat1 = map(float, a.region.split(',')); tiles = a.hires.split(',')
            cols = sorted({t[0] for t in tiles}); rows = sorted({t[1] for t in tiles}); k = 21600 / 90 / 4   # read tiles at 1/4 size (60 px per degree)
            mosaic = np.zeros((int(90 * k * len(rows)), int(90 * k * len(cols)), 3), np.uint8)
            for t in tiles:
                p = get(f'{NASA}21600x21600.{t}.jpg', os.path.join(tmp, t + '.jpg')); im = Image.open(p); im.draft('RGB', (5400, 5400))
                im = np.asarray(im.convert('RGB').resize((int(90 * k), int(90 * k)), Image.LANCZOS))
                r, c = rows.index(t[1]), cols.index(t[0]); mosaic[r * im.shape[0]:(r + 1) * im.shape[0], c * im.shape[1]:(c + 1) * im.shape[1]] = im
                os.remove(p)
            mlon0 = -180 + 90 * 'ABCD'.index(cols[0]); mlat1 = 90 - 90 * (int(rows[0]) - 1)
            x0 = int((lon0 - mlon0) * k); x1 = int((lon1 - mlon0) * k); ytop = int((mlat1 - lat1) * k); ybot = int((mlat1 - lat0) * k)
            sub = mosaic[ytop:ybot, x0:x1]; f = f'hires-{a.name}.jpg'
            layers[a.name] = {**to_mercator(sub, lon0, lon1, lat0, lat1, a.ppd, os.path.join(DATA, f)), 'file': f}
        json.dump(layers, open(lj, 'w'), indent=1); print('layers:', {k: (v['w'], v['h']) for k, v in layers.items()})
    finally: shutil.rmtree(tmp, ignore_errors=True)

if __name__ == '__main__': main()

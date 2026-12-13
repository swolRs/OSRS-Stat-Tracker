// Full-screen, zoomable map of Gielinor.
//
// Tiles are the RuneScape Wiki maps project's renders of the game map
// (github.com/mejrs/layers_osrs), loaded straight from GitHub. One unit on
// the map is one game tile: x runs east, y runs north, like in-game coordinates.

import { initTheme } from './theme-page.js';

const TILES = 'https://raw.githubusercontent.com/mejrs/layers_osrs/refs/heads/master/mapsquares/-1/{z}/{p}_{x}_{y}.png';
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const PLACES = [
  ['Lumbridge', 3222, 3218], ['Varrock', 3213, 3428], ['Grand Exchange', 3164, 3487], ['Edgeville', 3094, 3492],
  ['Falador', 2965, 3380], ['Draynor Village', 3093, 3244], ['Al Kharid', 3293, 3174], ['Catherby', 2808, 3434],
  ['Seers\' Village', 2725, 3485], ['Ardougne', 2662, 3305], ['Yanille', 2606, 3093], ['Port Sarim', 3023, 3208],
  ['Karamja', 2855, 3060], ['Canifis', 3494, 3483], ['Wilderness', 3100, 3750], ['Trollheim', 2890, 3680],
  ['Rellekka', 2660, 3660], ['Prifddinas', 3264, 6064], ['Hosidius', 1760, 3600], ['Mount Karuulm', 1311, 3807],
  ['Civitas illa Fortis', 1680, 3120], ['Fossil Island', 3730, 3830], ['Zanaris', 2412, 4434],
];

initTheme();

// Where to start: #x,y,zoom,floor in the address, so a view can be shared.
const m = /^#(-?\d+),(-?\d+)(?:,(-?[\d.]+))?(?:,(\d))?$/.exec(location.hash);
const [hx, hy, hz, hp] = m ? [+m[1], +m[2], m[3] == null ? NaN : +m[3], m[4] == null ? NaN : +m[4]] : [NaN, NaN, NaN, NaN];
let floor = Number.isFinite(hp) && hp >= 0 && hp <= 3 ? hp : 0;

const map = L.map('map', {
  crs: L.CRS.Simple,
  minZoom: -4,
  maxZoom: 6,
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  maxBounds: [[-1000, -1000], [13800, 13800]],
  maxBoundsViscosity: 0.5,
  attributionControl: true,
  zoomControl: true,
}).setView([Number.isFinite(hy) ? hy : 3218, Number.isFinite(hx) ? hx : 3222], Number.isFinite(hz) ? hz : 1);

const Tiles = L.TileLayer.extend({
  getTileUrl(c) {
    return L.Util.template(this._url, { z: c.z, p: floor, x: c.x, y: -(1 + c.y) });
  },
  // Empty sea squares aren't stored, so a missing tile is expected.
  createTile(coords, done) {
    const img = L.TileLayer.prototype.createTile.call(this, coords, done);
    img.onerror = (e) => e.preventDefault?.();
    return img;
  },
});

const layer = new Tiles(TILES, {
  minZoom: -4,
  maxNativeZoom: 4,
  maxZoom: 6,
  errorTileUrl: BLANK,
  className: 'osrs-tiles',
  attribution: 'Map tiles: <a href="https://github.com/mejrs/layers_osrs" target="_blank" rel="noopener">RuneScape Wiki maps project</a> · Old School RuneScape © Jagex',
}).addTo(map);

// Floors
const floorSel = document.getElementById('floor');
floorSel.value = String(floor);
floorSel.addEventListener('change', () => { floor = +floorSel.value; layer.redraw(); saveView(); });

// Jump to a place
const placeSel = document.getElementById('place');
placeSel.insertAdjacentHTML('beforeend', PLACES.map(([n], i) => `<option value="${i}">${n}</option>`).join(''));
placeSel.addEventListener('change', () => {
  const p = PLACES[+placeSel.value];
  if (p) map.flyTo([p[2], p[1]], Math.max(map.getZoom(), 2), { duration: 0.8 });
  placeSel.value = '';
});
document.getElementById('place-form').addEventListener('submit', (e) => e.preventDefault());

// Game coordinates under the pointer (or the centre, on touch screens).
const coords = document.getElementById('coords');
const showCoords = (ll) => { coords.textContent = `x ${Math.floor(ll.lng)}, y ${Math.floor(ll.lat)} · floor ${floor}`; };
map.on('mousemove', (e) => showCoords(e.latlng));
map.on('move', () => { if (!matchMedia('(hover: hover)').matches) showCoords(map.getCenter()); });
showCoords(map.getCenter());

function saveView() {
  const c = map.getCenter();
  history.replaceState(null, '', `#${Math.round(c.lng)},${Math.round(c.lat)},${map.getZoom()},${floor}`);
}
map.on('moveend', saveView);

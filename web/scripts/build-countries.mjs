// Builds web/public/geo/countries-50m.json from Natural Earth (via world-atlas),
// with each country tagged by its 2-letter code ("VN") instead of a number ("704").
// Run once (and again only to update the outlines): node web/scripts/build-countries.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import countries from 'i18n-iso-countries';

const require = createRequire(import.meta.url);
const atlas = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));

// Shapes Natural Earth gives no number to, by name
const BY_NAME = { Kosovo: 'XK', 'N. Cyprus': 'CY', Somaliland: 'SO' };

const shapes = atlas.objects.countries.geometries;
let tagged = 0;
const untagged = [];
for (const shape of shapes) {
  const name = shape.properties?.name ?? '?';
  const numeric = shape.id === undefined ? undefined : String(shape.id).padStart(3, '0');
  const code = (numeric && countries.numericToAlpha2(numeric)) || BY_NAME[name];
  if (code) {
    shape.id = code;
    tagged++;
  } else {
    delete shape.id; // drawn on the globe, but can't be tapped
    untagged.push(name);
  }
  delete shape.properties; // the app uses its own country names
}
delete atlas.objects.land;

writeFileSync('web/public/geo/countries-50m.json', JSON.stringify(atlas));
console.log(`${tagged} countries tagged; untagged: ${untagged.join(', ') || 'none'}`);

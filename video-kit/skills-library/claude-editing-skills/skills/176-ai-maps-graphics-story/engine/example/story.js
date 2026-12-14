// Europe's regions, the UN way: our own demo in the "map regions explainer" format.
// T(line) / T('line.N') / T.w(line, word) / T.end(line) give times from the voice (see lib/timing.js).
const NORTH = ['United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia', 'Lithuania'];
const WEST = ['France', 'Germany', 'Belgium', 'Netherlands', 'Luxembourg', 'Switzerland', 'Austria', 'Monaco', 'Liechtenstein'];
const SOUTH = ['Portugal', 'Spain', 'Italy', 'Greece', 'Albania', 'Bosnia and Herz.', 'Croatia', 'Montenegro', 'Macedonia', 'Serbia', 'Kosovo', 'Slovenia', 'Malta', 'Andorra', 'San Marino', 'Vatican'];
const EAST = ['Poland', 'Czechia', 'Slovakia', 'Hungary', 'Romania', 'Bulgaria', 'Moldova', 'Ukraine', 'Belarus', 'Russia'];
const CENTRAL = ['Germany', 'Poland', 'Czechia', 'Austria', 'Switzerland', 'Hungary', 'Slovakia', 'Slovenia', 'Liechtenstein'];
const COL = { north: '#2f8fe0', west: '#33b04a', south: '#e6cf2e', east: '#e2452c', tease: '#f39a1f', central: '#d6392b', cyprus: '#b24fd6' };
const EUROPE = { lon: 16, lat: 53, span: 62 };

export default (T) => {
  const say = (id, names) => names.map(([n, w, pop]) => ({ name: n, at: T.w(id, w ?? n.split(' ')[0]), pop }));
  return {
    duration: T.last + 1.4,
    cam: [
      { at: 0, lon: 25, lat: 47, span: 120 },
      { at: .1, lon: 16, lat: 53, span: 68, dur: 2.2 },                                   // push in on Europe
      { at: T('tease', -.15), lon: 33, lat: 53, span: 48, dur: .9 },                         // to the east
      { at: T.w('tease', 'what', -.2), lon: 14, lat: 50, span: 34, dur: .8 },                // to the middle
      { at: T('settle', -.1), ...EUROPE, dur: .9 },
      { at: T('count', -.45), ...EUROPE, span: 40, dur: .45, blur: true },                    // zoom-blur into the chart
      { at: T('people', -.3), lon: 18, lat: 52, span: 58, dur: .5, cut: true },
      { at: T('north', -.2), lon: 12, lat: 62, span: 46, dur: 1.1 },                         // north
      { at: T.w('north', 'Baltic', -.3), lon: 22, lat: 58, span: 26, dur: .8 },
      { at: T('west', -.25), lon: 5, lat: 49, span: 22, dur: 1.2, fly: true },               // west
      { at: T.w('west', 'Monaco', -.3), lon: 8.5, lat: 45.5, span: 10, dur: .9 },
      { at: T('south', -.2), lon: 14, lat: 41, span: 36, dur: 1.2 },                        // south
      { at: T.w('south', 'Balkans', -.4), lon: 20, lat: 43, span: 16, dur: .8 },
      { at: T('east', -.25), lon: 28, lat: 51, span: 36, dur: 1.1 },                         // east
      { at: T.w('east', 'Russia', -.2), lon: 62, lat: 58, span: 120, dur: 1.4, fly: true },  // all of Russia
      { at: T('where', -.2), lon: 15, lat: 51, span: 40, dur: 1.0, fly: true },
      { at: T('twist', -.1), lon: 15, lat: 51.5, span: 20, dur: .8 },
      { at: T('cyprus', -.2), lon: 33.2, lat: 35.1, span: 9, dur: 1.4, fly: true },          // Cyprus
      { at: T.w('cyprus', 'but', -.2), lon: 38, lat: 35, span: 34, dur: 1.0 },
      { at: T('end', -.4), lon: 22, lat: 52, span: 74, dur: 1.2 },                           // everything
    ],
    regions: [
      { countries: [...NORTH, ...WEST, ...SOUTH, ...EAST], color: '#ffffff', fill: 0, at: T.w('hook', 'forty'), until: T('tease', -.1),
        labels: [...NORTH, ...WEST, ...SOUTH, ...EAST].filter((n) => !['Monaco', 'Liechtenstein', 'San Marino', 'Vatican', 'Andorra', 'Malta', 'Kosovo', 'Luxembourg'].includes(n)).map((n, i) => ({ name: n, at: T.w('hook', 'forty') + i * .025, pop: false, size: .8 })) },
      { countries: EAST, color: COL.tease, at: T.w('tease', 'Eastern'), until: T.w('tease', 'what', -.1) },
      { countries: CENTRAL, color: COL.central, at: T.w('tease', 'Central'), until: T('settle', .2) },
      { countries: NORTH, color: COL.north, at: T('north', .3), tag: { text: 'Northern Europe', lon: 2, lat: 66, at: T.w('north', 'Northern') },
        labels: [...say('north', [['United Kingdom', 'UK'], ['Ireland'], ['Iceland'], ['Norway'], ['Sweden'], ['Finland'], ['Denmark']]),
          ...['Estonia', 'Latvia', 'Lithuania'].map((n, i) => ({ name: n, at: T.w('north', 'Baltic') + i * .2 }))] },
      { countries: WEST, color: COL.west, at: T('west', .1), tag: { text: 'Western Europe', lon: -1.5, lat: 45.3, at: T('west', .2) },
        labels: say('west', [['France'], ['Germany'], ['Belgium'], ['Netherlands'], ['Luxembourg'], ['Switzerland'], ['Austria'], ['Monaco'], ['Liechtenstein']]) },
      { countries: SOUTH, color: COL.south, at: T('south', .1), tag: { text: 'Southern Europe', lon: 8, lat: 37.6, at: T('south', .2) }, ink: '#222',
        labels: [...say('south', [['Portugal'], ['Spain'], ['Italy'], ['Greece']]),
          ...['Croatia', 'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Albania', 'Macedonia', 'Slovenia'].map((n, i) => ({ name: n, at: T.w('south', 'Balkans') + i * .1 }))] },
      { countries: EAST, color: COL.east, at: T('east', .2), tag: { text: 'Eastern Europe', lon: 36, lat: 47, at: T('east', .3) },
        labels: say('east', [['Poland'], ['Czechia'], ['Slovakia'], ['Hungary'], ['Romania'], ['Bulgaria'], ['Moldova'], ['Ukraine'], ['Belarus'], ['Russia']]) },
      { countries: ['Cyprus', 'N. Cyprus'], color: COL.cyprus, at: T('cyprus', .1), labels: [{ name: 'Cyprus', at: T('cyprus', .2), size: 1.6 }] },
    ],
    fx: [
      { type: 'title', text: 'Europe', at: .15, end: T.w('hook', 'forty', -.1), from: 'big', size: 150 },
      { type: 'title', text: '44 countries', at: T.w('hook', 'forty'), end: T('tease', -.2), y: .3, size: 84, color: '#ffe23d' },
      { type: 'title', text: 'Eastern Europe', at: T.w('tease', 'Eastern'), end: T.w('tease', 'what', -.15), from: 'big', size: 120, color: '#fff', stroke: 10, strokeColor: '#c46a0c' },
      { type: 'title', text: 'Central Europe', at: T.w('tease', 'Central'), end: T('settle', -.05), size: 104, y: .36 },
      { type: 'question', at: T.w('tease', 'Central', .25), end: T('settle', -.05), lon: 15.5, lat: 49.5, size: 300 },
      { type: 'slice', at: T('settle', .2), end: T.end('settle', .1), lines: [[.05, .2, .95, .55], [.55, .08, .35, .95], [0, .7, 1, .58]] },
      { type: 'tag', text: 'Northern', at: T('settle', .5), end: T.end('settle', .1), x: .52, y: .25, color: COL.north, size: 40 },
      { type: 'tag', text: 'Western', at: T('settle', .8), end: T.end('settle', .1), x: .25, y: .52, color: COL.west, size: 40 },
      { type: 'tag', text: 'Eastern', at: T('settle', 1.1), end: T.end('settle', .1), x: .75, y: .45, color: COL.east, size: 40 },
      { type: 'tag', text: 'Southern', at: T('settle', 1.4), end: T.end('settle', .1), x: .45, y: .74, color: COL.south, ink: '#222', size: 40 },
      { type: 'chart', at: T('count', -.15), end: T.end('count', .25), title: 'Countries per continent', step: .2,
        items: [{ label: 'Africa', value: '54 countries', continent: 'Africa' }, { label: 'Asia', value: '48 countries', continent: 'Asia' },
          { label: 'Europe', value: '44 countries', continent: 'Europe', hi: true }, { label: 'North America', value: '23 countries', continent: 'North America' },
          { label: 'Oceania', value: '14 countries', continent: 'Oceania' }, { label: 'South America', value: '12 countries', continent: 'South America' }] },
      { type: 'people', at: T('people', .1), end: T.end('people', .3), countries: [...NORTH, ...WEST, ...SOUTH, ...EAST], bbox: [-10, 36, 40, 64], n: 46, spread: 1.6, size: 38 },
      { type: 'counter', at: T.w('people', 'seven'), end: T.end('people', .3), value: 750, suffix: ' million', size: 96, y: .27, count: 1.4, label: 'people' },
      { type: 'circle', at: T.w('west', 'Monaco'), end: T.end('west', .3), lon: 7.42, lat: 43.74, r: .55 },
      { type: 'circle', at: T.w('west', 'Liechtenstein'), end: T.end('west', .3), lon: 9.55, lat: 47.15, r: .45 },
      { type: 'eyes', at: T('where', -.05), end: T.end('where', .5), lon: 15, lat: 50.5, size: 80 },
      { type: 'clouds', at: T.end('where', .2), end: T('twist', .1), words: ['NOT', 'LISTED'], seed: 4 },
      { type: 'tag', text: 'WESTERN', at: T.w('twist', 'Western'), end: T.end('twist', .4), lon: 10.4, lat: 51.2, color: COL.west, size: 40 },
      { type: 'tag', text: 'EASTERN', at: T.w('twist', 'Eastern'), end: T.end('twist', .4), lon: 19.4, lat: 52.2, color: COL.east, size: 40 },
      { type: 'tag', text: 'EU member', at: T.w('cyprus', 'European'), end: T.end('cyprus', .2), lon: 33.2, lat: 36.1, color: '#1f4fbf', size: 36 },
      { type: 'arrow', at: T.w('cyprus', 'Western', -.4), end: T.end('cyprus', .2), from: [34.2, 34.6], to: [41, 34.8], bend: -.25 },
      { type: 'tag', text: 'UN: Western Asia', at: T.w('cyprus', 'Western'), end: T.end('cyprus', .2), lon: 43.5, lat: 34.2, color: '#222', size: 36 },
    ],
  };
};

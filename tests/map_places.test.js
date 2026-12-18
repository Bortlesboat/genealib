'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const {readGedcom,formatGedcomFacts} = require('../scripts/gedcom.js');

const helpers = vm.createContext({});
for (const file of ['language_es','language_ca','language_ru','language_el','language','map_places']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../scripts',file+'.js'),'utf8'),helpers);
}
const {mapPlaceKey,missingMapPlaces,mapLocationsFile,readMapLocations,mapCoordinatePrompt} = helpers;

test('place exports contain only unique missing PLAC values, stable across interface languages', () => {
  const tree = readGedcom(`0 HEAD
0 @I1@ INDI
1 NAME Test /Person/
1 BIRT
2 PLAC Térmens, Lleida
3 TRAN Терменс
4 LANG ru
2 ADDR 123 Secret Street
2 DATE 19 SEP 1920
2 NOTE Private note
1 EVEN
2 PLAC Térmens, Lleida
1 EVEN
2 PLAC Existing
3 MAP
4 LATI N0
4 LONG E0
1 EVEN
2 PLAC Село "Мир"
1 EVEN
2 PLAC Previously imported
0 TRLR`);
  const imported = new Map([['Previously imported',[1,2]]]);
  for (const lang of ['en','es','ca','el','ru']) {
    formatGedcomFacts(tree,undefined,lang);
    const places = missingMapPlaces(tree.archive.events,imported);
    assert.deepEqual(JSON.parse(mapLocationsFile(places)), [
      {place:'Térmens, Lleida',latitude:null,longitude:null},
      {place:'Село "Мир"',latitude:null,longitude:null}
    ]);
  }
  const translated = tree.archive.events.find(event => event.place === 'Терменс');
  assert.equal(mapPlaceKey(translated),'Térmens, Lleida');
});

test('import accepts exact names, a UTF-8 BOM, zero and geographic limits and ignores extra fields', () => {
  const row = {place:'Térmens',latitude:0,longitude:0,notes:'ignored'};
  const result = readMapLocations('\uFEFF'+JSON.stringify([row,row,
    {...row,place:'Termens'},{...row,place:'térmens'},
    {place:'North',latitude:90,longitude:180},
    {place:'South',latitude:-90,longitude:-180}
  ]),new Set(['Térmens','North','South']));
  assert.equal(result.skipped,3);
  assert.deepEqual([...result.matches].map(([place,coord])=>[place,...coord]),[
    ['Térmens',0,0],['North',90,180],['South',-90,-180]
  ]);
});

test('invalid, conflicting and already resolved coordinates cannot replace existing ones', () => {
  const original = {place:'Original',coord:[1,2]};
  const events = [original,{place:'Imported'},{place:'Missing'},{place:'Ambiguous'}];
  const imported = new Map([['Imported',[5,6]]]);
  const missing = missingMapPlaces(events,imported);
  const row = {place:'Missing',latitude:10,longitude:20};
  const bad = [null,42,{}, {...row,place:'Original'},{...row,place:'Imported'},
    ...[null,false,'','10',-91,90.01].map(latitude=>({...row,latitude})),
    ...[null,true,'','20',181,-180.1].map(longitude=>({...row,longitude})),
    ...[3,4,3].map(longitude=>({...row,place:'Ambiguous',longitude}))];
  const result = readMapLocations(JSON.stringify(bad),missing);
  assert.equal(result.matches.size,0);
  assert.equal(result.skipped,bad.length);
  assert.equal(readMapLocations('[{"place":"Missing","latitude":1,"longitude":1e999}]',missing).matches.size,0);
  assert.equal(readMapLocations(mapLocationsFile(missing),missing).matches.size,0);
  assert.throws(()=>readMapLocations('{}',missing));
  assert.throws(()=>readMapLocations('[',missing));
  assert.deepEqual(original.coord,[1,2]);
  assert.deepEqual(imported.get('Imported'),[5,6]);
});

test('both prompts are localized and keep the file format identifiers unchanged', () => {
  const prompts = new Set();
  for (const language of ['en','es','ca','el','ru']) {
    vm.runInContext('viewerLanguage = "'+language+'"',helpers);
    assert.match(mapCoordinatePrompt(false),/JSON.*place.*latitude.*longitude.*null.*UTF-8/);
    assert.match(mapCoordinatePrompt(true),/GEDCOM.*PLAC.*MAP.*LATI.*LONG.*UTF-8/);
    for (const gedcom of [false,true]) {
      const prompt = mapCoordinatePrompt(gedcom);
      assert.doesNotMatch(prompt,/Térmens|Secret Street|Person/);
      prompts.add(prompt);
    }
  }
  assert.equal(prompts.size,10);
});

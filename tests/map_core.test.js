'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const api = vm.createContext({ui:s => s, viewerLanguage:'en'});
for (const file of ['map_core','map']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../scripts',file+'.js'),'utf8'),api);
}

test('map corners preserve geographic aspect ratio, include edges and round-trip', () => {
  for (const raw of ['35 -10 44 5','-90 -180 90 180','-30, 150, -20, 151']) {
    const corners = api.mapBounds(raw);
    const view = api.mapCamera(corners,1200,680);
    assert.ok(view.width <= 1200.001 && view.height <= 680.001);
    assert.ok(corners.every(p => api.mapContains(corners,p)));
    assert.ok(!api.mapContains(corners,null));
    api.mapViewportBounds(view).flat().forEach((v,i) => assert.ok(Math.abs(v-corners.flat()[i]) < 1e-8));
  }
  for (const invalid of ['north','0 0 1','0 0 1 0','1 2 3 -4','-91 -10 44 5','35 -10 44 Infinity']) {
    assert.throws(() => api.mapBounds(invalid), /southwest/);
  }
});

test('overlapping place names retain distinct coordinates and labels respect the crop', () => {
  const events = [[0,0],[0,0],[0,1],null].map(coord => ({place:'Example',coord}));
  const {places,pins} = api.mapEventPlaces(events,e => e.coord);
  assert.equal(places.length,1);
  assert.equal(places[0].count,4);
  assert.deepEqual(Array.from(pins,p => p.count),[2,1]);
  const view = {width:600,height:300,scale:40,dx:40,lat:0,lon:0,frame:{width:100,height:200}};
  const layout = api.mapPinLayout(pins,view,'',s => s.length*8);
  assert.equal(layout.pins.length,2);
  assert.equal(layout.reserve(200,60,249,70),false);
  assert.equal(layout.reserve(256,60,300,70),true);
});

test('the browser vector writer reproduces the installed API example from viewer events', () => {
  const {gunzipSync} = require('node:zlib');
  const source = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const vendor = file => fs.readFileSync(path.join(__dirname,'../scripts/vendor',file));
  const runtime = vm.createContext({TextDecoder,jspdf:require('../scripts/vendor/jspdf.umd.min.js')});
  for (const file of ['language_ca','language_es','language_ru','language','gedcom','tree_search',
                      'map','map_core','map_atlas','map_export']) {
    vm.runInContext(source('scripts/'+file+'.js'),runtime);
  }
  const tree = runtime.readGedcom(source('examples/royals/spain.ged'));
  runtime.formatGedcomFacts(tree,runtime.ui,'en');
  const events = runtime.filterMapEvents(runtime.mapArchiveItems(tree.archive),{century:'18'});
  const {pins} = runtime.mapEventPlaces(events,e => e.coord);
  const atlas = {
    shapes:runtime.atlasShapes(gunzipSync(vendor('map-shapes.gz'))),
    names:JSON.parse(gunzipSync(vendor('map-names.gz')))
  };
  const fonts = Object.fromEntries(['DejaVuSans','DejaVuSerif'].map(f => [f,vendor(f+'.ttf').toString('latin1')]));
  const config = {title:'Spanish monarchy',century:'18',detailed:false};
  const svg = runtime.mapVector(pins,atlas,fonts,config,'svg');
  const expected = source('docs/screenshots/spanish-monarchy-map.svg');
  assert.equal(svg.length,expected.length);
  assert.ok(svg === expected);
  const pdf = runtime.mapVector(pins,atlas,fonts,config,'pdf');
  assert.equal(Buffer.from(pdf.subarray(0,5)).toString(),'%PDF-');
});

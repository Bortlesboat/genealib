'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {DecompressionStream} = require('node:stream/web');
const test = require('node:test');
const vm = require('node:vm');

const read = [];
const atlas = vm.createContext({
  TextDecoder, Blob, Response, DecompressionStream, atob,
  document:{getElementById(id) {
    read.push(id);
    return {textContent:fs.readFileSync(path.join(__dirname,'../scripts/vendor',id+'.gz'),'base64')};
  }}
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../scripts/map_atlas.js'),'utf8'),atlas);

test('the offline map loads once on demand and unpacks all five layers', async () => {
  assert.deepEqual(read,[]);
  const pending = atlas.loadMapAtlas();
  assert.equal(atlas.loadMapAtlas(),pending);
  const {shapes,names} = await pending;
  assert.deepEqual(read,['map-shapes','map-names','map-towns']);
  for (const key of ['land','lakes','rivers','regions','borders']) {
    const {parts,xy} = shapes[key];
    assert.ok(parts.length && parts.length%5 === 0);
    let offset = 0;
    for (let i = 0; i < parts.length; i += 5) {
      const [end,l,b,r,t] = parts.subarray(i,i+5);
      assert.ok(end > offset && end <= xy.length && end%2 === 0);
      assert.ok(l >= -180000 && r <= 180000 && b >= -90000 && t <= 90000);
      for (; offset < end; offset += 2) {
        const x = xy[offset], y = xy[offset+1];
        if (x < l || x > r || y < b || y > t) assert.fail('Point outside its path bounds');
      }
    }
    assert.equal(offset,xy.length);
  }
  assert.ok(names.countries.some(row => row[3] === 'ES'));
  assert.ok(names.regions.some(row => row[4] === 'Lleida'));
});

test('truncated map streams reject so the viewer can use its basic outline', () => {
  assert.throws(() => atlas.atlasTowns(Uint8Array.of(1)),/Invalid map integer/);
  assert.throws(() => atlas.atlasTowns(Uint8Array.of(1,1,0,0,65)),/Missing label/);
  assert.throws(() => atlas.atlasShapes(Uint8Array.of(128)),/Invalid map integer/);
});

test('town longitude index and zoom thresholds cover the entire dataset', async () => {
  const {towns} = await atlas.loadMapAtlas();
  let count = 0, last = 0;
  for (const {rows,bands,base,minScale} of towns.groups) {
    assert.equal(base,count);
    assert.ok(last <= minScale);
    last = minScale;
    assert.equal(bands[0],0);
    assert.equal(bands[180],rows.length);
    for (let band = 0; band < 180; band++) {
      const left = (band-90)*2000;
      for (let i = bands[band]; i < bands[band+1]; i += 3) {
        assert.ok(rows[i] >= left && rows[i] < left+2000 && Math.abs(rows[i+1]) <= 90000);
        count++;
      }
    }
  }
  assert.equal(count,237848);
});

async function labels(lang,lon,lat,scale,occupied = []) {
  atlas.viewerLanguage = lang;
  const drawn = [];
  const ctx = {
    measureText:s => ({width:s.length*6}),
    fillText:s => drawn.push(s),
    strokeText(){}, beginPath(){}, arc(){}, fill(){}, stroke(){}
  };
  const view = {width:700,height:440,dx:scale*Math.cos(lat*Math.PI/180),lon,lat,scale};
  atlas.drawMapNames(ctx,await atlas.loadMapAtlas(),view,()=>true,new Set(occupied));
  return drawn;
}

test('nearby towns appear on zoom and defer to family labels', async () => {
  const close = await labels('ca',.72,41.72,1350);
  for (const name of ['Lleida','Térmens','Balaguer','Alguaire']) assert.ok(close.includes(name),name);
  assert.ok(!close.includes('Barcelona'));
  assert.ok(!(await labels('ca',.72,41.72,1350,['térmens'])).includes('Térmens'));
  const far = await labels('ca',.72,41.72,20);
  assert.ok(far.includes('ESPANYA'));
  assert.ok(!far.includes('Térmens'));
});

test('a curly apostrophe on a pin suppresses the matching straight-apostrophe atlas label', async () => {
  const town = "Ivars d'Urgell";
  assert.ok((await labels('ca',.72,41.72,1350)).includes(town));
  const drawn = await labels('ca',.72,41.72,1350,['ivars d’urgell']);
  assert.ok(!drawn.includes(town));
  assert.ok(drawn.includes('Balaguer'));
});

test('Spanish city and province labels agree on Lleida and Girona', async () => {
  const {names} = await atlas.loadMapAtlas();
  const drawn = await labels('es',1.7,41.9,180);
  for (const name of ['Lleida','Girona']) {
    const province = names.regions.find(row => row[4] === name);
    assert.equal(province[5] || province[4],name);
    assert.ok(drawn.includes(name));
  }
  assert.ok(!drawn.includes('Lérida') && !drawn.includes('Gerona'));
});

test('place names use the selected language where translations exist', async () => {
  for (const [lang,expected] of [['en','Moscow'],['es','Moscú'],['ca','Moscou'],['ru','Москва'],['el','Μόσχα']]) {
    assert.ok((await labels(lang,37.62,55.75,100)).includes(expected),expected);
  }
  assert.ok((await labels('el',23.73,37.98,100)).includes('Αθήνα'));
  assert.ok((await labels('el',23.73,37.98,12)).includes('ΕΛΛΑΔΑ'));
  assert.ok((await labels('ru',30.31,59.94,100)).includes('Санкт-Петербург'));
});

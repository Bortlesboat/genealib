// Data layout is shared with pack_map.py. All longitudes and latitudes are
// integer millidegrees in the packed streams, independent of GEDCOM precision.
function atlasReader(bytes) {
  let pos = 0;
  function unsigned() {
    let n = 0, shift = 0, b;
    do {
      if (pos >= bytes.length || shift > 28) throw new Error('Invalid map integer');
      b = bytes[pos++];
      n |= (b & 127) << shift;
      shift += 7;
    } while (b & 128);
    return n;
  }
  function delta() {
    const v = unsigned();
    return (v >>> 1) ^ -(v & 1);
  }
  function skipName() {
    const start = pos;
    pos = bytes.indexOf(0,start) + 1;
    if (!pos) throw new Error('Missing label terminator');
    return start;
  }
  return {unsigned,delta,skipName,done:() => pos === bytes.length};
}

function atlasShapes(bytes) {
  const read = atlasReader(bytes);
  function layer() {
    const count = read.unsigned(), size = read.unsigned();
    const parts = new Int32Array(count*5), xy = new Int32Array(size*2);
    // Store one bounding box per ring or line for fast viewport rejection.
    let p = 0;
    for (let i = 0; i < parts.length; i += 5) {
      const end = p + 2*read.unsigned();
      let x = 0, y = 0, l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
      while (p < end) {
        x += read.delta();
        y += read.delta();
        xy[p++] = x;
        xy[p++] = y;
        l = Math.min(l,x);
        b = Math.min(b,y);
        r = Math.max(r,x);
        t = Math.max(t,y);
      }
      parts[i] = end;
      parts[i+1] = l;
      parts[i+2] = b;
      parts[i+3] = r;
      parts[i+4] = t;
    }
    if (p !== xy.length) throw new Error('Invalid map layer');
    return {parts,xy};
  }
  const shapes = {land:layer(),lakes:layer(),rivers:layer(),regions:layer(),borders:layer()};
  if (!read.done()) throw new Error('Invalid map data');
  return shapes;
}

function atlasTowns(bytes) {
  const read = atlasReader(bytes), decoder = new TextDecoder();
  const groups = [];
  let base = 0;
  while (!read.done()) {
    const rank = read.unsigned(), count = read.unsigned();
    const rows = new Int32Array(count*3);
    // Sorted by 2-degree longitude bands, then by latitude band. A close
    // view only examines a few bands and decodes the names that fit on screen.
    const bands = new Uint32Array(181);
    let x = 0, y = 0, band = 0;
    for (let i = 0; i < rows.length; i += 3) {
      x += read.delta();
      y += read.delta();
      rows[i] = x;
      rows[i+1] = y;
      rows[i+2] = read.skipName();
      while (band < 180 && x >= (band-90)*2000) bands[band++] = i;
    }
    bands.fill(rows.length,band);
    groups.push({rows,bands,base,minScale:Math.min(680,5*2**((22-rank)*.53))});
    base += count;
  }
  return {groups,name:offset => decoder.decode(bytes.subarray(offset,bytes.indexOf(0,offset)))};
}

let atlasPromise;
function loadMapAtlas() {
  async function inflate(id) {
    const data = document.getElementById(id).textContent;
    let bytes;
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(data);
    else {
      const raw = atob(data);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return atlasPromise ??= Promise.all([
    inflate('map-shapes').then(atlasShapes),
    inflate('map-names').then(b => JSON.parse(new TextDecoder().decode(b))),
    inflate('map-towns').then(atlasTowns)
  ]).then(([shapes,names,towns]) => ({shapes,names,towns}));
}

function drawMapGeography(ctx, shapes, view) {
  const {width,height,dx,scale,lon,lat} = view;
  const x0 = width/2-lon*dx, y0 = height/2+lat*scale;
  const sx = dx/1000, sy = scale/1000;
  const left = (-2-x0)/sx, right = (width+2-x0)/sx;
  const bottom = (y0-height-2)/sy, top = (y0+2)/sy;
  const land = '#f8f5e9', water = '#d6e9ed';
  function layer({parts,xy},color,weight,fill) {
    ctx.beginPath();
    let end = 0;
    for (let i = 0; i < parts.length; i += 5) {
      const start = end;
      end = parts[i];
      if (parts[i+1] > right || parts[i+3] < left || parts[i+2] > top || parts[i+4] < bottom) continue;
      if (fill && (parts[i+3]-parts[i+1])*sx < .8 && (parts[i+4]-parts[i+2])*sy < .8) continue;
      let px = x0+xy[start]*sx, py = y0-xy[start+1]*sy;
      ctx.moveTo(px,py);
      for (let j = start+2; j < end; j += 2) {
        const x = x0+xy[j]*sx, y = y0-xy[j+1]*sy;
        // Skip intermediate points on the same side of the screen, including
        // on continent-sized rings. Keep entry and exit segments for winding.
        if (j+2 < end) {
          if (Math.abs(x-px)+Math.abs(y-py) < 1 ||
              (x < -2 && px < -2 && xy[j+2] < left) ||
              (x > width+2 && px > width+2 && xy[j+2] > right) ||
              (y < -2 && py < -2 && xy[j+3] > top) ||
              (y > height+2 && py > height+2 && xy[j+3] < bottom)) continue;
        }
        ctx.lineTo(x,y);
        px = x;
        py = y;
      }
      if (fill) ctx.closePath();
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  layer(shapes.land,'#769c9f',.85,land);
  if (view.detailed !== false && scale >= 6) layer(shapes.rivers,scale < 14 ? '#accdd5' : '#83b4ca',scale < 25 ? .72 : 1.25);
  layer(shapes.lakes,'#8ab5bf',.75,water);
  if (view.detailed !== false && scale >= 10) {
    ctx.setLineDash([3,2]);
    layer(shapes.regions,scale < 20 ? '#aeb4a7' : '#969e8e',.8);
    ctx.setLineDash([]);
  }
  layer(shapes.borders,'#687568',scale < 5 ? .75 : 1.3);
}

// Pin symbols and labels have already claimed space. Draw background names
// in priority order, with a halo for readability.
function drawMapNames(ctx, atlas, view, reserve, pinLabels) {
  const {width,height,dx,scale,lon,lat} = view;
  const {countries,regions,variants} = atlas.names;
  const {groups,name} = atlas.towns || {};
  // Match typographic and straight apostrophes without changing the displayed spelling.
  const labelKey = text => text.toLowerCase().replaceAll('’',"'");
  const labeled = new Set(Array.from(pinLabels,labelKey));
  const x0 = width/2-lon*dx, y0 = height/2+lat*scale;
  const column = ['en','es','ru','ca','el'].indexOf(viewerLanguage);
  const display = typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames([viewerLanguage],{type:'region',style:'short',fallback:'none'}) : null;
  function write(text,x,y,kind) {
    const town = kind === 'town', region = kind === 'region';
    const key = labelKey(text);
    if (labeled.has(key)) return;
    const w = ctx.measureText(text).width;
    let start = town ? x+6 : x-w/2;
    const gap = town && scale < 100 ? 11 : 5;
    if (!reserve(town ? x-4 : start-2,y-9,start+w+2,y+9,gap)) {
      if (!town || !reserve(x-w-8,y-9,x+4,y+9,gap)) return;
      start = x-w-6;
    }
    labeled.add(key);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fffdf5';
    ctx.fillStyle = town ? '#394d47' : region ? '#717359' : '#536350';
    if (town) {
      ctx.beginPath();
      ctx.arc(x,y,2.1,0,2*Math.PI);
      ctx.stroke();
      ctx.fill();
    }
    ctx.strokeText(text,start,y);
    ctx.fillText(text,start,y);
  }
  ctx.textBaseline = 'middle';
  function areas(entries) {
    const country = entries === countries;
    if (country ? scale > 72 : scale < 25 || scale > 520) return;
    ctx.font = country ? (scale < 2 ? '600 10px Inter, sans-serif' : '600 12px Inter, sans-serif') : 'italic 13px Georgia, serif';
    for (const row of entries) {
      const [lng,latitude,rank,iso] = row;
      if (country ? rank > 1.7 && scale < 2**(rank-.9) : scale < 25*2**((rank-2)/2)) break;
      const x = x0+lng*dx, y = y0-latitude*scale;
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const label = (iso && display?.of(iso)) || row[4+column] || row[4];
      write(country ? label.toLocaleUpperCase(viewerLanguage) : label,x,y,country ? 'country' : 'region');
    }
  }
  const left = Math.max(0,Math.floor((lon-width/(2*dx))/2)+90);
  const right = Math.min(180,Math.floor((lon+width/(2*dx))/2)+91);
  function settlements(min,max) {
    ctx.font = min < 35 ? '500 12px Inter, sans-serif' : '11.5px Inter, sans-serif';
    for (const {rows,bands,base,minScale} of groups) {
      if (scale < minScale || minScale >= max) break;
      if (minScale < min) continue;
      for (let i = bands[left]; i < bands[right]; i += 3) {
        const x = x0+rows[i]*dx/1000, y = y0-rows[i+1]*scale/1000;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        const translation = column && variants[base+i/3]?.[column-1];
        write(translation || name(rows[i+2]),x,y,'town');
      }
    }
  }
  // At regional zoom prioritize capitals over country labels. Preserve
  // the city dot when a province shares its capital's name.
  if (view.detailed === false) { areas(countries); return; }
  const capitals = scale >= 16 ? 8 : 0;
  settlements(0,capitals);
  areas(countries);
  settlements(capitals,35);
  areas(regions);
  settlements(35,Infinity);
}

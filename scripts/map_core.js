// Do not turn an open date limit into the year of an event.
function mapYears(date) {
  if (!date || /^(before |after |until |FROM (?!.* TO )|AFT |BEF |TO )/i.test(date)) return null;
  const years = Array.from(date.matchAll(/\b(\d{3,4})\b/g), m => Number(m[1]));
  if (!years.length || years.length > 2 || years[1] < years[0]) return null;
  return [years[0], years[1] ?? years[0]];
}

function eventCenturies(date) {
  const span = mapYears(date);
  if (!span) return [];
  const [first,last] = span.map(year => Math.ceil(year/100));
  return Array.from({length:last-first+1}, (_,i) => first+i);
}

function mapDecades(items) {
  const counts = new Map();
  for (const {years} of items) {
    if (!years) continue;
    for (let d = years[0] - years[0]%10; d <= years[1]; d += 10) {
      counts.set(d,(counts.get(d) || 0)+1);
    }
  }
  if (!counts.size) return [];
  const start = Math.min(...counts.keys()), end = Math.max(...counts.keys());
  return Array.from({length:(end-start)/10+1}, (_,i) => {
    const year = start + i*10;
    return {year,count:counts.get(year) || 0};
  });
}

function inDecade(years, decade) {
  return !decade || Boolean(years && years[0] <= decade+9 && years[1] >= decade);
}

function archiveGenerations(anchor, graph) {
  const generations = new Map();
  if (!anchor) return generations;
  for (const [id, depth] of kinshipDistances([[anchor, 0]], graph.parents)) generations.set(id, -depth);
  for (const [id, depth] of kinshipDistances([[anchor, 0]], graph.children)) {
    if (id !== anchor && generations.has(id)) generations.delete(id);
    else generations.set(id, depth);
  }
  return generations;
}

// Shared by the browser, the command line and the Python package. A coordinate
// pair is always [latitude, longitude], including the two corners of a view.
function mapBounds(value) {
  let corners = value;
  if (typeof value === 'string') {
    const fields = value.trim().split(/[\s,]+/);
    if (fields.length === 4 && fields.every(s => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))) {
      corners = [fields.slice(0,2).map(Number), fields.slice(2).map(Number)];
    }
  }
  if (Array.isArray(corners) && corners.length === 2 &&
      corners.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) {
    const [[s,w],[n,e]] = corners;
    if (s >= -90 && n <= 90 && w >= -180 && e <= 180 && n-s >= 1e-9 && e-w >= 1e-9) return corners;
  }
  throw new Error(ui('Enter southwest and northeast corners in latitude, longitude order.'));
}

function mapContains([[s,w],[n,e]], coord) {
  return coord && coord[0] >= s && coord[0] <= n && coord[1] >= w && coord[1] <= e;
}

function mapRatio(lat) {
  return Math.max(.12,Math.cos(lat*Math.PI/180));
}

function mapViewportBounds({width,height,lon,lat,scale}) {
  const x = width/(2*scale*mapRatio(lat)), y = height/(2*scale);
  return [[Math.max(-90,lat-y),Math.max(-180,lon-x)],[Math.min(90,lat+y),Math.min(180,lon+x)]];
}

function mapCamera([[s,w],[n,e]], width, height) {
  const lat = (n+s)/2, lon = (e+w)/2;
  const scale = Math.min(width/((e-w)*mapRatio(lat)),height/(n-s));
  const dx = scale*mapRatio(lat);
  return {lat,lon,scale,dx,width:(e-w)*dx,height:(n-s)*scale};
}

function fitMapCamera(points,width,height) {
  if (!points.length) return {lon:0,lat:0,scale:Math.min(width/360,height/180)};
  let bottom = 90, top = -90, left = 180, right = -180;
  for (const {coord:[y,x]} of points) {
    bottom = Math.min(bottom,y);
    top = Math.max(top,y);
    left = Math.min(left,x);
    right = Math.max(right,x);
  }
  const lat = (bottom+top)/2;
  const zoom = Math.min(Math.max(1,width-62)/((right-left)*mapRatio(lat)),
                        Math.max(1,height-66)/(top-bottom));
  return {lon:(left+right)/2,lat,scale:Math.min(points.length === 1 ? 50 : 1450,zoom)};
}

function mapArchiveItems(archive) {
  return archive.events.filter(e => e.place).map(item => ({...item,years:mapYears(item.rawDate || item.date)}));
}

function filterMapEvents(events, {ids, name, generations, event, decade, generation, century, search}) {
  const normalize = text => foldTreeText(text).replace(/\s+/g,' ').trim();
  const q = normalize(search || '');
  return events.filter(item => {
    if ((event && event !== item.tag) || !inDecade(item.years,decade)) return false;
    const people = ids ? item.ids.filter(id => ids.has(id)) : item.ids;
    if (ids && !people.length) return false;
    if (generation && !people.some(id => String(generations.get(id) ?? '?') === generation)) return false;
    if (century && (century === '?' ? item.years :
        !eventCenturies(item.rawDate || item.date).includes(Number(century)))) return false;
    return !q || normalize([...people.map(name),item.place,ui(eventNames[item.tag]),item.type].join(' ')).includes(q);
  });
}

function mapEventPlaces(events, point) {
  const places = new Map(), pins = new Map();
  for (const item of events) {
    const label = item.place, coord = point(item);
    if (!places.has(label)) places.set(label,{label,count:0});
    places.get(label).count++;
    if (!coord) continue;
    // A translated place can have more than one coordinate.
    const key = JSON.stringify([label,...coord]);
    if (!pins.has(key)) pins.set(key,{label,coord,count:0});
    pins.get(key).count++;
  }
  const order = (a,b) => b.count-a.count || a.label.localeCompare(b.label,viewerLanguage);
  return {places:[...places.values()].sort(order),pins:[...pins.values()].sort(order)};
}

// Reserve all pin positions before placing any labels. The same collision
// rules leave room for the atlas labels in the remaining space.
function mapPinLayout(points, view, selected, measure) {
  const {width,height,dx,scale,lon,lat} = view;
  const frame = view.frame || view;
  const insetX = (width-frame.width)/2, insetY = (height-frame.height)/2;
  const boxes = [], pins = [], labeled = new Set();
  function reserve(l,t,r,b,gap = 0) {
    if (l < insetX+2 || r > width-insetX-2 || t < insetY+2 || b > height-insetY-2 ||
        boxes.some(box=>box[0]<r+gap && box[1]<b+gap && box[2]>l-gap && box[3]>t-gap)) return false;
    boxes.push([l,t,r,b]);
    return true;
  }
  for (const p of points) {
    const x = width/2+(p.coord[1]-lon)*dx, y = height/2-(p.coord[0]-lat)*scale;
    if (x < -1e-6 || x > width+1e-6 || y < -1e-6 || y > height+1e-6) continue;
    const active = selected === p.label, r = active ? 10 : 5+Math.log2(p.count+1);
    pins.push({p,x,y,active,r});
    boxes.push([x-r-1,y-r-1,x+r+1,y+r+1]);
  }
  pins.sort((a,b)=>Number(b.active)-Number(a.active));
  for (const pin of pins) {
    const {p,x,y,r} = pin;
    const maxWidth = Math.min(235,frame.width*.68);
    let label = p.label;
    if (measure(label) > maxWidth) {
      const chars = Array.from(label).slice(0,48);
      while (chars.length && measure(chars.join('')+'…') > maxWidth) chars.pop();
      label = chars.join('')+'…';
    }
    const w = measure(label)+5, offset = r+5;
    const center = Math.max(insetX+3,Math.min(width-insetX-w-3,x-w/2));
    const candidates = [[x+offset,y],[x-offset-w,y],[center,y-offset-9],[center,y+offset+9]];
    // A neighbour may clip just one corner of the label. Try sliding it
    // along the pin before moving it further away from the event.
    if (pin.active || p.count > 1) {
      for (const shift of [r/2,-r/2,r,-r]) {
        candidates.push([x+offset,y+shift],[x-offset-w,y+shift]);
      }
      candidates.push([x+offset+16,y],[x-offset-w-16,y],[center,y-offset-25],[center,y+offset+25]);
    }
    for (const [left,cy] of candidates) {
      if (!reserve(left,cy-9,left+w,cy+9,1)) continue;
      labeled.add(p.label.split(',')[0].trim().toLowerCase());
      pin.text = {label,x:left+2,y:cy+4};
      break;
    }
  }
  return {pins,reserve,labeled};
}

function mapEventRows(events, point, ids, name) {
  return events.map(e => ({
    people:e.ids.filter(id => !ids || ids.has(id)).map(id => ({id,name:name(id)})),
    tag:e.tag,type:e.type,date:e.date,place:e.place,coordinates:point(e) || null,
    imported:!e.coord && !!point(e),lines:e.lines,sources:e.refs
  }));
}

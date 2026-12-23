function wireArchive(archive, name, select, visible, reference, kinship, personOptions, copyMap, setHideAddresses) {
  const get = id => document.getElementById(id);
  const panel = get('archive-panel'), scope = get('archive-scope'), query = get('archive-query');
  const event = get('map-event'), century = get('map-century'), generation = get('map-generation');
  const place = get('map-place'), results = get('archive-list'), more = get('archive-more');
  const slider = get('map-decade'), bars = get('map-bars'), allYears = get('map-all-years');
  const anchorChoice = get('map-reference'), person = get('map-person'), people = new Set();
  const status = get('map-status'), area = get('map-bounds'), title = get('map-title');
  const detail = get('map-detail');
  function scopeIds() {
    const ids = scope.value === 'visible' ? visible() : null;
    if (!people.size) return ids;
    return ids ? new Set([...people].filter(id => ids.has(id))) : people;
  }
  const imported = new Map();
  const point = item => item.coord ?? imported.get(mapPlaceKey(item));
  let mapItems, preview;
  // Filter dates using their original GEDCOM qualifiers in every language.
  const dates = item => item.rawDate || item.date;
  let generations, items, shown, matches, filtered;
  let decade = null, scoped = [];
  const map = archiveMap(id => {
    place.value = id;
    listPlaces();
    if (window.innerWidth < 880) place.scrollIntoView({block:'center'});
  },() => showArea());
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function options(select, title, values) {
    select.replaceChildren(new Option(title,''));
    for (const [id, label] of values) select.add(new Option(label, id));
  }
  function setupMap() {
    const anchor = anchorChoice.value;
    generations = archiveGenerations(anchor, kinship());
    const levels = [...new Set(generations.values())].sort((a,b) => a-b);
    options(generation,ui('Everyone'),levels.map(d => [d,d === 0 ? ui('Reference')
      : Math.abs(d) + ui(d < 0 ? ' up' : ' down')])
      .concat([['?', ui('Other relatives')]]));
    // Keep the summary row stable while the timeline or other filters change.
    get('archive-note').parentElement.hidden = !anchor && mapItems.every(item => item.coord);
    get('archive-note').textContent = anchor ? ui('Generations relative to ') + name(anchor) + '.' : '';
  }
  function setScope() {
    const ids = scopeIds();
    scoped = ids ? mapItems.filter(item => item.ids.some(id => ids.has(id))) : mapItems;
    options(event,ui('All events'),Array.from(new Set(scoped.map(e => e.tag)), tag => [tag,ui(eventNames[tag]) || tag]));
    options(century,ui('All'),Array.from(new Set(scoped.flatMap(e => eventCenturies(dates(e)))))
      .sort((a,b) => a-b).map(n => [n,centuryLabel(n)]).concat([['?', ui('Unknown')]]));
    decade = null;
    const bins = mapDecades(scoped);
    slider.disabled = !bins.length;
    slider.min = bins[0]?.year ?? 0;
    slider.max = bins[bins.length-1]?.year ?? 0;
    slider.value = slider.min;
    get('map-first').textContent = bins.length ? slider.min : '';
    get('map-last').textContent = bins.length ? Number(slider.max)+9 : '';
    const peak = Math.max(1,...bins.map(b => b.count));
    bars.replaceChildren(...bins.map(({year,count},i) => {
      const bar = element('span','');
      bar.style.left = (bins.length===1 ? 50 : 100*i/(bins.length-1))+'%';
      bar.style.width = 85/bins.length+'%';
      bar.style.height = count ? Math.max(8,100*Math.sqrt(count/peak))+'%' : '0';
      bar.title = year+'–'+(year+9)+' – '+countLabel(count, 'record');
      return bar;
    }));
  }
  function showPeriod() {
    const period = slider.disabled ? ui('No dates') : decade ? decade+'–'+(decade+9) :
      century.value ? century.selectedOptions[0].text : slider.min+'–'+(Number(slider.max)+9);
    get('map-period').textContent = period;
    slider.setAttribute('aria-valuetext',period);
    allYears.setAttribute('aria-pressed',String(!decade && !century.value));
    bars.querySelector('.active')?.classList.remove('active');
    if (decade) bars.children[(decade-Number(slider.min))/10].classList.add('active');
  }
  function renderRows() {
    const ids = scopeIds();
    for (const item of items.slice(shown, shown + 20)) {
      const row = document.createElement('article');
      for (const id of namedPeopleFirst(item.ids, name)) {
        if (ids && !ids.has(id)) continue;
        const button = element('button', name(id));
        button.onclick = () => {
          if (preview) return preview(id,button);
          panel.close();
          select(id);
        };
        row.append(button);
      }
      const coordinate = point(item);
      row.append(element('p', item.lines.join(' – ')),
        element('small', !coordinate ? ui('No coordinates') : item.coord
          ? coordinate.join(', ') : uiMessage('Imported coordinates ({0})',coordinate.join(', '))));
      if (item.refs.length) row.append(element('p', item.refs.join(' – ')));
      results.append(row);
    }
    shown = results.children.length;
    more.hidden = shown >= items.length;
  }
  function list(next) {
    items = next;
    const missing = missingMapPlaces(items,imported).size;
    get('locations-open').hidden = !missing && !imported.size;
    const counts = get('locations-count');
    counts.replaceChildren();
    if (missing) counts.append(element('span',uiMessage('Places without coordinates ({0})',missing)));
    if (imported.size) counts.append(element('span',uiMessage('Imported places ({0})',imported.size)));
    shown = 0;
    get('archive-count').textContent = items.length ? countLabel(items.length, 'event') : ui('No matching events');
    results.replaceChildren();
    results.parentElement.scrollTop = 0;
    renderRows();
  }
  function listPlaces() {
    const selected = place.value;
    list(matches.filter(e => !selected || (selected === '?' ? !point(e) : e.place === selected)));
    map.select(selected);
  }
  function showArea(selected = '') {
    const bounds = map.area();
    matches = bounds ? filtered.filter(item => mapContains(bounds,point(item))) : filtered;
    const {places} = mapEventPlaces(matches,point);
    options(place,ui('All places') + ' (' + places.length + ')',[['?', ui('No coordinates') + ' (' + matches.filter(e=>!point(e)).length + ')'],
      ...places.map(p => [p.label,p.label + ' (' + p.count + ')'])]);
    if (selected) {
      if (selected !== '?' && !places.some(p => p.label === selected)) place.add(new Option(selected + ' (0)',selected));
      place.value = selected;
    }
    listPlaces();
  }
  function update(keepView = false, selected = keepView && place.value) {
    status.textContent = '';
    showPeriod();
    filtered = filterMapEvents(scoped,{ids:scopeIds(),name,generations,event:event.value,
      generation:generation.value,century:century.value,decade,search:query.value});
    // Keep every pin for Fit pins, even while an explicit area limits the list.
    map.update(mapEventPlaces(filtered,point).pins,keepView);
    showArea(selected);
  }
  function refreshItems() {
    mapItems = mapArchiveItems(archive);
    const choices = personOptions().map(option => [option.value,option.textContent]);
    const anchor = anchorChoice.value;
    options(anchorChoice,ui('Reference person'),choices);
    anchorChoice.value = anchor;
    options(person,ui('Everyone'),choices);
  }
  get('map-hide-addresses').onchange = async function () {
    await setHideAddresses(this.checked);
    refreshItems();
    changeScope(true);
  };
  function open(settings, previewPerson = null) {
    // An inline map can preview a person without navigating away from the guide.
    preview = previewPerson;
    query.value = '';
    query.placeholder = ui('Place, person or event…');
    refreshItems();
    anchorChoice.value = reference() || '';
    people.clear();
    get('map-people').replaceChildren();
    if (settings) {
      scope.value = 'all';
      for (const [key,coord] of settings.imported) imported.set(key,coord);
      for (const id of settings.people) addPerson(id);
      anchorChoice.value = settings.reference || '';
      query.value = settings.search;
      detail.checked = settings.detailed;
      title.value = settings.title;
    }
    setupMap();
    setScope();
    if (settings) {
      event.value = settings.event || '';
      generation.value = settings.generation || '';
      century.value = settings.century || '';
      if (settings.decade) slider.value = decade = settings.decade;
    }
    if (preview) panel.show();
    else panel.showModal();
    map.open();
    if (settings?.bounds) map.frame(settings.bounds);
    update(false,settings?.place);
    panel.scrollTop = 0;
    if (preview) return () => {
      mapItems = mapArchiveItems(archive);
      changeScope(true);
    };
  }
  anchorChoice.onchange = () => { setupMap(); update(); };
  function addPerson(id) {
    if (!id) {
      people.clear();
      get('map-people').replaceChildren();
    } else if (!people.has(id)) {
      people.add(id);
      const remove = element('button', name(id)+' ×');
      remove.onclick = () => {
        people.delete(id);
        remove.remove();
        changeScope();
      };
      get('map-people').append(remove);
    }
  }
  person.onchange = () => {
    addPerson(person.value);
    person.value = '';
    changeScope();
  };
  detail.onchange = () => map.schedule();
  get('map-apply').onclick = () => {
    try {
      map.frame(mapBounds(area.value));
      showArea();
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
      area.focus();
    }
  };
  area.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); get('map-apply').click(); }
  };
  get('map-copy').onclick = async () => {
    const value = map.showBounds();
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = ui('Map bounds copied.')+' '+value;
    } catch {
      get('map-options').open = true;
      area.value = value;
      area.focus();
      area.select();
      status.textContent = ui('Copy the selected text manually.');
    }
  };
  function exportSettings() {
    return {title:title.value.trim() || ui('Family events'),event:event.value,century:century.value,
      decade,bounds:map.exportBounds(),detailed:detail.checked};
  }
  get('copy-map').onclick = () => {
    const filters = {...exportSettings(),search:query.value,place:place.value};
    filters.century = filters.century === '?' ? 'unknown' : Number(filters.century) || null;
    if (generation.value) filters.generation = generation.value === '?' ? 'other' : Number(generation.value);
    if (filters.detailed) delete filters.detailed;
    copyMap({filters,people:[...people],reference:anchorChoice.value,current:scope.value === 'visible',imported});
  };
  const saveAs = get('map-save-as');
  for (const format of ['svg','pdf','png','data']) {
    get('map-'+format).onclick = async () => {
      const config = exportSettings();
      const {bounds} = config;
      const records = bounds ? items.filter(e => mapContains(bounds,point(e))) : items;
      const {pins} = mapEventPlaces(records,point);
      if (format === 'data') {
        const payload = {bounds,pins,decades:mapDecades(records),events:mapEventRows(records,point,scopeIds(),name)};
        downloadTree(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'genealib-events.json');
        return;
      }
      if (!pins.length) { status.textContent = ui('No mapped events in this area.'); return; }
      saveAs.disabled = true;
      status.textContent = '';
      try {
        const atlas = await loadMapAtlas();
        const encoded = JSON.parse(get('tree-pdf-fonts').textContent);
        const vector = format === 'pdf' ? 'pdf' : 'svg';
        const content = mapVector(pins,atlas,atob(encoded['tree-sans']),config,vector);
        const file = new Blob([content],{type:vector === 'svg' ? 'image/svg+xml' : 'application/pdf'});
        downloadTree(format === 'png' ? await svgToPng(file) : file,'genealib-map.'+format);
      } catch (error) {
        status.textContent = ui('Could not export the map.');
        console.error(error);
      } finally {
        saveAs.disabled = false;
      }
    };
  }
  for (const control of [event,generation]) control.onchange = () => update();
  function changeScope(keepView = false) {
    const previous = event.value, period = century.value, year = decade;
    setScope();
    if ([...event.options].some(option => option.value === previous)) event.value = previous;
    if ([...century.options].some(option => option.value === period)) century.value = period;
    if (year && year >= Number(slider.min) && year <= Number(slider.max)) {
      decade = year;
      slider.value = year;
    }
    update(keepView);
  }
  scope.onchange = () => changeScope();
  century.onchange = () => { decade = null; update(); };
  slider.oninput = slider.onclick = () => {
    if (slider.disabled || decade === slider.valueAsNumber) return;
    decade = slider.valueAsNumber;
    century.value = '';
    update(true);
  };
  slider.onkeydown = e => {
    if (e.key==='Enter' || e.key===' ') { e.preventDefault(); slider.oninput(); }
  };
  bars.onclick = e => {
    if (slider.disabled) return;
    const {left,width} = bars.getBoundingClientRect();
    const index = Math.round((e.clientX-left)/width*(bars.childElementCount-1));
    slider.value = Number(slider.min)+index*10;
    slider.oninput();
  };
  allYears.onclick = () => { decade = null; century.value = ''; update(true); };
  place.onchange = () => { listPlaces(); map.focus(place.value); };
  query.oninput = () => update();
  more.onclick = renderRows;
  wireMapLocations(imported, () => items, () => mapItems,
    () => update(false,place.value === '?' ? '' : place.value));
  get('open-map').onclick = () => open();
  return open;
}

function archiveMap(choose,areaChanged) {
  const get = id => document.getElementById(id);
  const svg = get('place-map'), canvas = get('map-base'), ctx = canvas.getContext('2d');
  const panel = get('archive-panel');
  const pointers = new Map();
  let atlas, outline, points = [], selected = '', width, height, request, gesture;
  let lat = 0, lon = 0, scale = 0, autoFit = true;
  const worldScale = () => Math.min(width/360,height/180);
  const xScale = () => scale*mapRatio(lat);
  let fixedBounds;
  function bounds() {
    return fixedBounds || mapViewportBounds({width,height,lon,lat,scale});
  }
  function showBounds() {
    const values = bounds().flat().map(value => Number(value.toFixed(9)));
    const field = get('map-bounds');
    if (document.activeElement !== field) field.value = values.join(' ');
    return values.join(' ');
  }
  function frame(corners) {
    autoFit = false;
    fixedBounds = corners;
    ({lon,lat,scale} = mapCamera(corners,width,height));
    schedule();
  }

  function schedule() {
    if (!request && panel.open) request = requestAnimationFrame(draw);
  }
  function setView(x,y,z) {
    const reset = fixedBounds;
    fixedBounds = null;
    lon = Math.max(-180,Math.min(180,x));
    lat = Math.max(-90,Math.min(90,y));
    scale = Math.max(worldScale(),Math.min(30000,z));
    if (scale === worldScale()) lat = lon = 0;
    if (reset) areaChanged();
    schedule();
  }
  function fit(group = points) {
    autoFit = group === points;
    const view = fitMapCamera(group,width,height);
    setView(view.lon,view.lat,view.scale);
  }
  function resize() {
    if (!panel.open || !svg.clientWidth || width === svg.clientWidth && height === svg.clientHeight) return;
    const oldScale = worldScale();
    width = svg.clientWidth;
    height = svg.clientHeight;
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    const ratio = Math.min(window.devicePixelRatio || 1,2);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    if (fixedBounds) frame(fixedBounds);
    else if (autoFit) fit();
    else setView(lon,lat,scale*worldScale()/oldScale);
  }
  new ResizeObserver(resize).observe(svg);

  function open() {
    fixedBounds = null;
    resize();
    if (atlas) return;
    get('map-loading').hidden = false;
    loadMapAtlas().then(data => {
      atlas = data;
      get('map-loading').hidden = true;
      schedule();
    }).catch(() => {
      // Older viewers without gzip support can still plot the family pins.
      get('map-loading').hidden = true;
      get('map-basic').hidden = false;
    });
  }

  function draw() {
    request = null;
    if (!panel.open) return;
    showBounds();
    const dx = xScale(), view = {width,height,dx,scale,lon,lat,detailed:get('map-detail').checked};
    const frameSize = fixedBounds && mapCamera(fixedBounds,width,height);
    view.frame = frameSize;
    const clip = frameSize ? 'inset('+Math.max(0,(height-frameSize.height)/2)+'px '+Math.max(0,(width-frameSize.width)/2)+'px)' : '';
    canvas.style.clipPath = svg.style.clipPath = clip;
    ctx.clearRect(0,0,width,height);
    if (atlas) drawMapGeography(ctx,atlas.shapes,view);
    else {
      outline ??= new Path2D(get('land').textContent);
      ctx.save();
      ctx.translate(width/2-lon*dx,height/2+lat*scale);
      ctx.scale(dx,scale);
      ctx.fillStyle = '#f8f5e9';
      ctx.fill(outline,'evenodd');
      ctx.restore();
    }
    ctx.font = 'bold 13px Inter, sans-serif';
    const {pins:visible,reserve,labeled} = mapPinLayout(fixedBounds ?
      points.filter(p => mapContains(fixedBounds,p.coord)) : points,view,selected,s => ctx.measureText(s).width);
    const pins = document.createDocumentFragment();
    const focus = document.activeElement?.getAttribute('aria-label');
    let restore;
    for (const {p,x,y,active,r,text} of visible) {
      const title = p.label+' ('+p.count+')';
      const pin = treeSvgElement('g',{transform:'translate('+x+' '+y+')',role:'button',tabindex:0,'aria-label':title});
      pin.append(treeSvgElement('title',{},title),treeSvgElement('circle',{r,fill:active?'#b64a1d':'#23644e',
        'fill-opacity':.93,stroke:'#fff','stroke-width':2}));
      if (text) pin.append(treeSvgElement('text',{x:text.x-x,y:text.y-y,'font-size':13,'font-weight':700,
        fill:active?'#8c391d':'#154735',stroke:'#fffdf5','stroke-width':3.5,'paint-order':'stroke'},text.label));
      pin.onclick = () => choose(p.label);
      pin.onkeydown = e => {
        if (e.key==='Enter' || e.key===' ') { e.preventDefault(); choose(p.label); }
      };
      if (title === focus && svg.contains(document.activeElement)) restore = pin;
      pins.prepend(pin);
    }
    if (atlas) drawMapNames(ctx,atlas,view,reserve,labeled);
    svg.replaceChildren(pins);
    restore?.focus({preventScroll:true});
  }

  // Keep the same geographic point under the pointer or pinch midpoint.
  function anchor(x,y) {
    return {lng:lon+(x-width/2)/xScale(),latitude:lat-(y-height/2)/scale,zoom:scale};
  }
  function move(ref,x,y,z) {
    autoFit = false;
    const zoom = Math.max(worldScale(),Math.min(30000,z));
    const center = Math.max(-90,Math.min(90,ref.latitude+(y-height/2)/zoom));
    const dx = zoom*Math.max(.12,Math.cos(center*Math.PI/180));
    setView(ref.lng-(x-width/2)/dx,center,zoom);
  }
  function zoom(factor,x=width/2,y=height/2) {
    move(anchor(x,y),x,y,scale*factor);
  }
  function position(e) {
    const rect = svg.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  }
  function midpoint() {
    const [[x,y],[u,v]=[x,y]] = pointers.values();
    return [(x+u)/2,(y+v)/2,Math.max(1,Math.hypot(x-u,y-v))];
  }
  function startGesture() {
    if (!pointers.size) return;
    const [x,y,distance] = midpoint();
    gesture = {...anchor(x,y),distance,x,y};
  }
  svg.onpointerdown = e => {
    if (e.button !== 0) return;
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,position(e));
    startGesture();
    // A gesture can begin on a pin, especially in a dense cluster. Capture
    // on the map so replacing the pins while zooming keeps both fingers.
    if (pointers.size === 1) gesture.tap = e.target.closest('[role=button]')?.onclick;
  };
  svg.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,position(e));
    const [x,y,distance] = midpoint();
    if (gesture.tap && Math.hypot(x-gesture.x,y-gesture.y) < 5) return;
    gesture.tap = null;
    move(gesture,x,y,gesture.zoom*distance/gesture.distance);
  };
  svg.onlostpointercapture = svg.onpointercancel = svg.onpointerup = e => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointerup') gesture.tap?.();
    startGesture();
  };
  svg.onwheel = e => {
    e.preventDefault();
    const delta = e.deltaY*(e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1);
    zoom(2**(-Math.max(-200,Math.min(200,delta))/320),...position(e));
  };
  svg.ondblclick = e => {
    if (!e.target.closest('[role=button]')) zoom(2,...position(e));
  };
  get('map-in').onclick = () => zoom(2);
  get('map-out').onclick = () => zoom(.5);
  get('map-fit').onclick = () => fit();
  get('map-world').onclick = () => { autoFit = false; setView(0,0,worldScale()); };
  return {
    open, frame, showBounds, schedule, area:() => fixedBounds,
    exportBounds:() => autoFit ? null : bounds(),
    update(next,keepView) {
      points = next;
      if (!keepView && !fixedBounds) fit();
      else schedule();
    },
    select(label) { selected = label; schedule(); },
    focus(label) {
      if (fixedBounds) return;
      const group = points.filter(p=>p.label===label);
      if (group.length === 1) {
        autoFit = false;
        setView(group[0].coord[1],group[0].coord[0],Math.max(scale,100));
      } else fit(group.length ? group : points);
    }
  };
}

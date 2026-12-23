function batchMap(inputs, config, locations, report) {
  const {tree,resolve,name,visible,suggestions,graph} = batchInput(inputs,config,report === true);
  const people = config.person.map(resolve);
  const ids = people.length ? new Set(people.filter(id => !visible || visible.has(id))) : visible;
  const reference = config.reference && resolve(config.reference);
  const generations = archiveGenerations(reference,graph);
  const all = mapArchiveItems(tree.archive);
  const {matches:imported,skipped} = readMapLocations(locations,missingMapPlaces(all,new Map()));
  const point = e => e.coord ?? imported.get(mapPlaceKey(e));
  if (config.event && !Object.hasOwn(eventNames,config.event)) throw new Error('Unknown GEDCOM event tag.');
  const bounds = config.bounds != null ? mapBounds(config.bounds) : null;
  const events = filterMapEvents(all,{...config,name,ids,generations}).filter(e =>
    (!config.place || (config.place === '?' ? !point(e) : e.place === config.place)) &&
    (!bounds || mapContains(bounds,point(e))));
  if (report === 'html') {
    if (!events.length) throw new Error('No matching events for this map.');
    const {language,event,century,decade,generation,place,search,detailed,title} = config;
    tree.initialMap = {language,event,century,decade,generation,place,search,detailed,title,
      reference,bounds,people:ids ? [...ids] : [],imported:[...imported]};
    if (config.hide_addresses) tree.initialMap.hide_addresses = true;
    return tree;
  }
  const {pins} = mapEventPlaces(events,point);
  const excluded = new Set(config.exclude);
  const missing = [...missingMapPlaces(events,imported)].filter(place => !excluded.has(place))
    .sort((a,b) => a.localeCompare(b,viewerLanguage));
  const data = {pins,missing:JSON.parse(mapLocationsFile(missing)),skipped};
  if (report) {
    data.bounds = bounds || (pins.length ? mapViewportBounds({width:1200,height:680,...fitMapCamera(pins,1200,680)}) : null);
    data.people = tree.people.filter(p => !ids || ids.has(p.id)).map(({id,name}) => ({id,name,generation:generations.get(id) ?? null}));
    data.suggestions = suggestions;
    data.decades = mapDecades(events);
    data.events = mapEventRows(events,point,ids,name);
  }
  return data;
}

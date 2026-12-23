// A draft contains a single graphic. Check the ordered identities before
// resolving local IDs or thumbnail numbers. Never import URLs or image data.
async function graphicIdentity(model, images) {
  const values = [model.privateEdition,model.anonymized || false,
    model.people.map(p => [p.id,p.name,p.sex,p.pickerName]),model.links,
    model.families.map(f => [f.partners,f.children])];
  if (images) values.push(images.map(i => [i.path,i.fileIndex,i.title,i.crop,i.role]));
  const bytes = new TextEncoder().encode(JSON.stringify(values));
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n => n.toString(16).padStart(2,'0')).join('');
}

function graphicSettings(data,{options,media,archiveImages,snapshot,graph}) {
  const check = value => {
    if (!value) throw new Error(ui('Choose a valid Genealib graphic draft.'));
    return value;
  };
  const string = (s = '',limit = 160) => {
    check(typeof s === 'string' && s.length <= limit);
    return s;
  };
  const id = key => {
    check(key == null || options.has(key));
    return key || null;
  };
  const layout = data.layout;
  check(['tree','generations','paths','branches','records'].includes(layout));
  const {mask = -1,width = 100,photos = true,partners = layout === 'generations',include = false} = data;
  check([photos,partners,include].every(v => typeof v === 'boolean'));
  check(Number.isInteger(width) && width >= 60 && width <= 500 && width%5 === 0);
  check([-1,0,1,2,3].includes(mask));
  const chosen = {first:id(data.first),second:id(data.second),third:id(data.third),me:id(data.me)};
  let source = snapshot;
  // Preserve a tree's exact visible subset, including expanded lines and
  // anonymous sibling junctions, without replacing the open viewer's tree.
  if (data.selection) {
    const {people,common,edges,through,first,second} = data.selection;
    check(Array.isArray(people) && Array.isArray(common) && Array.isArray(edges));
    const nodes = new Set(people);
    check(people.every(k => options.has(k) || typeof k === 'string' && /^siblings-\d+$/.test(k)));
    check(common.every(k => nodes.has(k)));
    for (const edge of edges) {
      check(Array.isArray(edge) && edge.length === 3 && nodes.has(edge[0]) && nodes.has(edge[1])
        && edge[0] !== edge[1] && [0,1,2].includes(edge[2]));
    }
    source = {...snapshot,first:id(first),second:id(second),
      selection:{people:nodes,common:new Set(common),edges,through:id(through)}};
  }
  let route, comparison;
  if (['generations','paths','branches'].includes(layout) && chosen.first && chosen.second && chosen.first !== chosen.second) {
    const {first,second} = chosen;
    const through = first === source.first && second === source.second && source.selection.through;
    const paths = through ? focusedKinshipGraph(graph,source.selection.edges) : graph;
    comparison = shareConnections(first,second,paths,through);
    const {routes,groups} = comparison;
    const count = layout === 'generations' ? routes.length : groups.length + Number(layout === 'paths');
    if (data.route != null) {
      check(Number.isInteger(data.route) && data.route >= 1 && data.route <= count);
      route = data.route;
    }
  } else check(data.route == null);
  const imageIndex = (list,key) => {
    if (typeof key === 'string') {
      const match = list.filter(i => i.title === key);
      check(match.length === 1);
      return list.indexOf(match[0]);
    }
    check(Number.isInteger(key) && key >= 0 && key <= list.length);
    return key-1;
  };
  const edits = new Map();
  check(Array.isArray(data.cards || []));
  for (const entry of data.cards || []) {
    const person = check(id(entry.person));
    check(!edits.has(person));
    const edit = {name:string(entry.name,100),detail:string(entry.caption)};
    if (entry.image != null) {
      const index = imageIndex(media.get(person) || [],entry.image);
      edit.index = index === -1 ? '' : String(index);
    }
    edits.set(person,edit);
  }
  let rows;
  if (data.records != null) {
    check(layout === 'records' && Array.isArray(data.records));
    rows = data.records.map(({heading,name,description,citation,images = []}) => {
      check(Array.isArray(images) && images.length <= 2);
      return {heading:string(heading),name:string(name),description:string(description,500),citation:string(citation),
        images:images.map(key => archiveImages[imageIndex(archiveImages,key)])};
    });
  }
  return {source,chosen,layout,mask,width,photos,partners,include,route,comparison,edits,rows,
    title:string(data.title),subtitle:string(data.subtitle,360),summary:string(data.summary,360),note:string(data.note,360)};
}

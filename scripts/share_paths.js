// The text comparison can merge equivalent labels. An image needs the actual
// trails, stopping at the first meeting and counting a couple only once.
function shareConnections(first, second, graph, through) {
  const left = ancestryPaths(first,graph), right = ancestryPaths(second,graph);
  if (left.cyclic || right.cyclic) throw new RangeError('Circular ancestry');
  const routes = kinshipRoutes(first,second,graph,left,right,false,undefined,4096)
    .filter(route => !through || route.ancestors.has(through));
  const families = new Map();
  for (const route of routes) {
    const key = JSON.stringify([...route.ancestors].sort());
    if (!families.has(key)) families.set(key,{roots:[...route.ancestors],routes:[]});
    families.get(key).routes.push(route);
  }
  return {routes,groups:[...families.values()]};
}

function sharePathCount(routes) {
  const sides = ['first','second'].map(side => new Set(routes.map(r => JSON.stringify(r[side]))).size);
  return sides[0]*sides[1] === routes.length && routes.length > 1
    ? sides.join(' × ') + ' = ' + countLabel(routes.length,'path') : '';
}

function shareStep(graph, parent, child) {
  return graph.parents.get(child)?.find(([id]) => id === parent)?.[1] || 1;
}

// A single vertical line has no horizontal gaps to adjust.
function shareHasBranches({people,edges}) {
  if (people.size < 2) return false;
  if (edges.length !== people.size-1) return true;
  const parents = new Set(), children = new Set();
  for (const [a,b,steps] of edges) {
    if (!steps || parents.has(a) || children.has(b)) return true;
    parents.add(a);
    children.add(b);
  }
  return false;
}

// Draw the union of the selected trails. In a summary retain the junctions,
// their immediate branches and the endpoints. A dash always denotes a gap.
function shareNetwork(routes, graph, simplify, partners = false) {
  const common = new Set(), parents = new Map(), children = new Map();
  function connect(parent,child) {
    if (!parents.has(child)) parents.set(child,new Set());
    if (!children.has(parent)) children.set(parent,new Set());
    parents.get(child).add(parent);
    children.get(parent).add(child);
  }
  for (const {ancestors,first,second} of routes) {
    for (const id of ancestors) common.add(id);
    for (const path of [first,second]) {
      if (!path.length) continue;
      for (const id of ancestors) connect(id,path.at(-1));
      for (let i=1;i<path.length;i++) connect(path[i],path[i-1]);
    }
  }
  const people = new Set([...common,...parents.keys()]);
  if (simplify) {
    for (const id of people) {
      const up = parents.get(id), down = children.get(id);
      if (common.has(id) || up?.size !== 1 || down?.size !== 1) continue;
      const [above] = up, [below] = down;
      if (common.has(above) || children.get(above).size > 1 || parents.get(below).size > 1) continue;
      people.delete(id);
    }
  }
  const edges = [];
  for (const id of people) {
    for (let parent of parents.get(id) || []) {
      const step = people.has(parent) ? shareStep(graph,parent,id) : 2;
      while (!people.has(parent)) parent = parents.get(parent).values().next().value;
      edges.push([parent,id,step]);
    }
  }
  if (partners) {
    const pairs = new Set();
    for (const [parent,child,step] of edges.slice()) {
      if (step !== 1 || pairs.has(child)) continue;
      const partner = shareOtherParent(graph,parent,child);
      if (!partner || parents.get(child).has(partner)) continue;
      pairs.add(child);
      people.add(partner);
      edges.push([partner,child,1]);
    }
  }
  return {people,common,edges};
}

function shareOtherParent(graph,parent,child) {
  const parents = graph.birthParents.get(child);
  if (parents?.length === 2 && parents.includes(parent)) return parents.find(id => id !== parent);
}

// A third line must descend from the same ancestor(s). In particular,
// don't attach a half sibling to both members of a couple.
function shareDescent(person, roots, graph) {
  const queue = [person], next = new Map([[person,null]]);
  for (const child of queue) {
    const parents = graph.parents.get(child) || [];
    if (roots.every(root => parents.some(([id]) => id === root))) {
      const line = [];
      for (let id=child;id;id=next.get(id)) line.push(id);
      return line;
    }
    for (const [id] of parents) {
      if (next.has(id) || roots.includes(id)) continue;
      next.set(id,child);
      queue.push(id);
    }
  }
  return null;
}

function shareGenerations(route, graph, third, me, includePartner) {
  const roots = [...route.ancestors];
  const lines = [route.first,route.second].filter(line => line.length).map(line => [...line].reverse());
  if (includePartner && lines.length === 1 && roots.length === 1) {
    const partner = shareOtherParent(graph,roots[0],lines[0][0]);
    if (partner) roots.push(partner);
  }
  if (third) {
    const line = shareDescent(third,roots,graph);
    if (!line) return null;
    lines.push(line);
  }
  if (me && !lines.some(line => line.includes(me)) && !roots.includes(me)) {
    const line = lines.find(path => graph.birthParents.get(me)?.includes(path.at(-1)));
    if (line) line.push(me);
  }
  // Resolve partners per parent-child link. A person's other marriages
  // must not introduce an unrelated surname into the line of descent.
  const partners = lines.map(line => line.map((parent,i) => {
    if (!includePartner) return;
    return shareOtherParent(graph,parent,line[i+1]);
  }));
  const people = new Set([...roots,...lines.flat(),...partners.flat().filter(Boolean)]);
  return {roots,lines,people,partners};
}

// Mask the reference person's own ancestors only, even when the image
// includes a public figure in the same generation. Never edit the model.
function shareAliases(me, depth, graph, sex) {
  const labels = new Map();
  if (!me || depth < 0) return labels;
  const terms = [
    ['Me','Me','Me'],
    ['My dad','My mom','My parent'],
    ['My grandpa','My grandma','My grandparent'],
    ['My great-grandpa','My great-grandma','My great-grandparent']
  ];
  // Walk in generation order so an explicit grandparent link cannot
  // override a nearer relationship. Protect other recorded parents too.
  const levels = terms.map(() => new Map());
  levels[0].set(me,true);
  for (let n=0;n<=depth;n++) {
    for (const [id,known] of levels[n]) {
      if (labels.has(id)) continue;
      labels.set(id,known ? ui(kinshipForm(sex(id),...terms[n])) : ui('Private'));
      if (n === depth) continue;
      for (const [parent,steps] of graph.parents.get(id) || []) {
        if (n+steps <= depth) levels[n+steps].set(parent,known || levels[n+steps].get(parent));
      }
      for (const [parent,kind] of graph.familyParents.get(id) || []) {
        levels[n+1].set(parent,levels[n+1].get(parent) || (known && familyLine(kind)));
      }
    }
  }
  return labels;
}

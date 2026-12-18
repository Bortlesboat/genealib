// Only use dates included in this edition. Raw dates keep these hints
// independent of the language used to display a date.
function wildwoodBirthYears(archive) {
  const years = new Map();
  for (const {tag, owner, rawDate} of archive?.events || []) {
    if (tag !== 'BIRT' || years.has(owner)) continue;
    const range = mapYears(rawDate);
    if (range) years.set(owner, (range[0] + range[1]) / 2);
  }
  return years;
}

const wildwoodGap = 24, wildwoodLane = 18;

// A branch has a preferred horizontal interval proportional to its size.
// An undated household borrows a generation from its closest dated relatives.
// These are local layout hints, never dates added to the person's record.
function wildwoodHints(blocks, root, years) {
  const generation = 27;
  for (const block of blocks) {
    block.groups.sort((a,b) => a.port - b.port);
    // Let big branches grow up the middle. Only reorder the local layout
    // groups, leaving the original sibling list alone.
    for (const group of block.groups) {
      if (group.children.length < 3 || !group.children.some(child => child.children.length)) continue;
      const largestFirst = group.children.slice().sort((a,b) => b.mass - a.mass);
      const left = largestFirst.filter((_,i) => i % 2 === 1);
      group.children = left.reverse().concat(largestFirst.filter((_,i) => i % 2 === 0));
    }
    block.children = block.groups.flatMap(group => group.children);
    block.mass = block.width + block.children.reduce((sum, child) => sum + child.mass, 0);
    block.year = years.get(block.entry) ?? Array.from(block.offsets.keys(), id => years.get(id))
      .find(year => year !== undefined);
    if (block.year === undefined) {
      const dated = block.children.filter(child => child.year !== undefined);
      if (dated.length) block.year = Math.min(...dated.map(child => child.year)) - generation;
    }
  }
  root.year ??= 0;
  root.left = 0;
  root.span = 1;
  for (let i = blocks.length-1; i >= 0; i--) {
    const block = blocks[i];
    let left = block.left;
    block.center = left + block.span/2;
    block.measureOrder = block.year;
    for (const child of block.children) {
      child.year = Math.max(block.year + 1, child.year ?? block.year + generation);
      child.left = left;
      child.span = block.span * child.mass / (block.mass - block.width);
      left += child.span;
    }
  }
  // Preserve the width budget of the original branch packing. Its
  // priorities are only used to measure width. Each household keeps its
  // own year for placement, regardless of the ages of its siblings.
  const latestBirth = Math.max(...blocks.map(b => b.year));
  for (const block of blocks) {
    for (const group of block.groups) {
      const leaves = group.children.filter(child => !child.children.length);
      const latest = Math.max(...leaves.map(child => child.year));
      for (const leaf of leaves) {
        const cohort = latest - leaf.year <= 12 ? latest : leaf.year;
        leaf.measureOrder = cohort >= latestBirth - generation ? latestBirth + 1 : cohort;
        leaf.parentYear = block.year;
      }
    }
  }
}

function sharedWildwoodLane(a, b) {
  return a && !a.show && !b.show && a.source === b.source && a.port === b.port;
}

// Test the leftmost feasible packing. Limit detours around crowded cards,
// with more freedom at the tips where no descendants need space below.
function fitsWildwoodRow(pending, chosen, limit, slack) {
  // Count runs of waiting siblings in each gap without rescanning the
  // whole generation every time we try one more card.
  const gap = (start, end) => start === end ? 0
    : (pending[end-1].lane - pending[start].lane + 1) * wildwoodLane;
  let left = 0, start = 0;
  for (const {index, half, goal} of chosen) {
    left += gap(start, index);
    const x = Math.max(left + half, goal - slack);
    if (x > goal + slack || x + half > limit) return false;
    left = x + half;
    start = index + 1;
  }
  return left + gap(start, pending.length) <= limit;
}

function measureWildwoodRow(pending, limit) {
  const byPriority = pending.slice().sort((a,b) => a.block.measureOrder - b.block.measureOrder
    || (b.block.parentYear ?? 0) - (a.block.parentYear ?? 0));
  const last = byPriority[0].block.measureOrder + 17;
  const tips = pending.every(s => !s.block.children.length);
  const slack = Math.max(190, limit / (tips ? 9 : 16));
  const chosen = [];
  let used = 0;
  for (const slot of byPriority) {
    if (slot.block.measureOrder > last || used >= limit) break;
    if (used && used + 2*slot.half > limit) continue;
    let index = chosen.length;
    while (index && chosen[index-1].index > slot.index) index--;
    chosen.splice(index, 0, slot);
    if (used && !fitsWildwoodRow(pending, chosen, limit, slack)) {
      chosen.splice(index, 1);
      continue;
    }
    slot.show = true;
    used += 2*slot.half;
  }
  return wildwoodLane;
}

// Take an oldest-first prefix of the available households. Keep pending
// in branch order so stems never have to cross just to sort the cards.
function chooseWildwoodDecade(pending, limit, reserve = 0) {
  const sorted = pending.slice().sort((a,b) => a.block.year - b.block.year);
  const first = sorted[0].block;
  let end = (Math.floor(first.year / 10) + 1) * 10;

  // Even an exceptionally wide first household must fit alongside the
  // waiting branches. Compress their gaps before considering a later year.
  const lanes = pending.at(-1).lane;
  const laneWidth = Math.min(wildwoodLane, limit / (2*lanes), (limit - first.width) / (lanes+2));
  if (laneWidth < wildwoodLane) sorted[0].half = (first.width + laneWidth)/2;

  const waiting = lanes * laneWidth;
  let width = waiting;
  const widths = [];
  for (const slot of sorted) {
    const {index, block} = slot;
    if (block.year >= end) break;
    // A card replaces one lane, potentially leaving waiting siblings on
    // either side. Track the exact width of each possible row break.
    const before = sharedWildwoodLane(pending[index-1], slot) ? 1 : 0;
    const after = sharedWildwoodLane(pending[index+1], slot) ? 1 : 0;
    width += 2*slot.half + (before + after - 1) * laneWidth;
    widths.push(width);
    slot.show = true;
    // A child only becomes available on the next row. Avoid placing a
    // later-born relative ahead of that child in the same decade.
    for (const child of block.children) end = Math.min(end, child.year);
  }
  // On a narrow canvas, filling every last gap can send a whole bundle
  // of stems to the opposite edge and back. Wrap the decade earlier,
  // reserving up to two extra lane widths per waiting branch for bends.
  const available = limit - Math.min(reserve, 2*waiting);
  if (width > available) {
    // Balance a crowded decade across rows without skipping a birth year.
    const count = Math.ceil(width / available);
    const target = waiting + (width - waiting) / count;
    let take = 1;
    while (take < widths.length && widths[take] <= available &&
           Math.abs(widths[take] - target) < Math.abs(widths[take-1] - target)) take++;
    for (let i = take; i < widths.length; i++) sorted[i].show = false;
  }
  return laneWidth;
}

// Sweep away from the root. In each row a branch either gets a household
// or keeps a narrow lane open for the stem to a later row. Replacing each
// household in place with its children keeps unrelated branches apart.
function wildwoodRows(root, limit, chooseRow) {
  const rows = [];
  let pending = [{block:root, port:0}];
  while (pending.length) {
    let lane = 0;
    for (const [index,slot] of pending.entries()) {
      if (!sharedWildwoodLane(pending[index-1], slot)) lane++;
      slot.lane = lane;
      slot.index = index;
      slot.half = (slot.block.width + wildwoodGap)/2;
      slot.goal = Math.max(slot.half, Math.min(limit - slot.half, limit * slot.block.center));
    }
    const laneWidth = chooseRow(pending, limit);
    const row = {slots:[], width:0};
    rows.push(row);
    const active = pending;
    pending = [];
    for (const slot of active) {
      const prev = row.slots.at(-1);
      if (sharedWildwoodLane(prev, slot)) {
        pending.push({source:prev, block:slot.block, port:0});
        continue;
      }
      slot.source?.next.push(slot);
      row.slots.push(slot);
      const {block, show} = slot;
      slot.width = show ? 2*slot.half : laneWidth;
      row.width += slot.width;
      slot.entry = show ? block.offsets.get(block.entry) ?? 0 : 0;
      slot.next = [];
      if (!show) {
        pending.push({source:slot, block, port:0});
        continue;
      }
      for (const group of block.groups) {
        for (const child of group.children) pending.push({source:slot, block:child, port:group.port});
      }
    }
  }
  return rows;
}

function spaceWildwoodRows(rows, width, naturalWidth) {
  const preferred = new Map();
  const added = Math.max(0, width - naturalWidth);
  for (const [i,row] of rows.entries()) {
    // Spend the extra space on passing branches first. Keep the measured
    // card sizes and the decade breaks stable as the tree gets wider.
    const weight = row.slots.reduce((n,s) => n + (s.show ? 1 : 2), 0);
    const extra = Math.min(32 * added/naturalWidth, added/weight);
    const spread = Math.min(1, (i + 1)/4);
    for (const slot of row.slots) {
      slot.width += extra * (slot.show ? 1 : 2);
      slot.goal = width * (0.5 + spread * (slot.block.center - 0.5));
      slot.x = slot.goal;
    }
  }
  // Relax toward both ends of each stem while enforcing the card and lane
  // widths on every pass. Empty lanes are free to drift between branches.
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[pass % 2 ? rows.length-1-i : i];
      for (const slot of row.slots) {
        const {source, port, entry, next, goal} = slot;
        const from = source ? source.x + port - entry : goal;
        const to = next.length ? next.reduce((sum, child) =>
          sum + child.x + child.entry - child.port, 0) / next.length : goal;
        preferred.set(slot, !source ? goal : slot.show ? (goal + from + to)/3 : (from + to)/2);
      }
      fitComparisonRow(row.slots, preferred, 0, width);
    }
  }
  // Keep the relaxed positions for the leaves. Place each earlier fork
  // above its outer entries, including invisible lanes between decades.
  for (let i=rows.length-2; i>=0; i--) {
    const {slots} = rows[i];
    for (const slot of slots) {
      const {next} = slot;
      if (!next.length || next.some(child => child.port !== next[0].port)) continue;
      slot.min = slot.max = branchCenter(next.map(child => child.x+child.entry))-next[0].port;
      slot.priority = next.length > 1 ? 2 : 1;
    }
    centerBranchRow(slots,0,width);
  }
}

// A passing branch can go anywhere in the open space between its two
// neighbors. Follow one straight line through as many rows as possible.
// When the range of visible slopes closes, turn at the limiting edge.
function straightenWildwoodRun(start, points) {
  for (let i = 0; i < points.length;) {
    let low = -Infinity, high = Infinity, left, right;
    for (let j = i; j < points.length; j++) {
      const point = points[j], dy = point.y - start.y;
      const min = (point.min - start.x) / dy, max = (point.max - start.x) / dy;
      if (min > high) break;
      if (max < low) {
        high = low;
        right = left;
        break;
      }
      if (min >= low) { low = min; left = j; }
      if (max <= high) { high = max; right = j; }
    }
    for (; i <= right; i++) {
      const {slot, key, y} = points[i];
      if (slot) slot[key] = start.x + high*(y - start.y);
    }
    const y = points[right].y;
    start = {x:start.x + high*(y - start.y), y};
  }
}

function straightenWildwoodRows(starts) {
  // Sweep in both directions so neighboring stems can move together
  // without collapsing the space reserved for either one.
  for (let pass = 0; pass < 2; pass++) {
    for (const first of starts) {
      const points = [];
      let slot = first;
      while (!slot.show) {
        const {left, right, width} = slot;
        for (const key of ['upper','lower']) {
          if (key === 'lower' && slot.next.length > 1) break;
          const bound = neighbor => neighbor.show ? neighbor.x : neighbor[key];
          const min = left ? bound(left) + (left.width+width)/2 : width/2;
          const max = right ? bound(right) - (right.width+width)/2 : slot.limit-width/2;
          points.push({slot,key,y:key === 'upper' ? slot.top : slot.bottom,min,max:Math.max(min,max)});
        }
        if (slot.next.length > 1) break;
        slot = slot.next[0];
      }
      const x = slot.show ? slot.upper : slot.lower;
      points.push({y:slot.show ? slot.top : slot.bottom, min:x, max:x});
      straightenWildwoodRun({x:first.source.lower + first.port,y:first.source.bottom},points);
    }
    starts.reverse();
  }
}

// Adjacent curves sweeping across the same horizontal interval can look
// like a single stroke. Stagger their turns in branch order, reserving
// extra height only between the rows that need it.
function wildwoodForkGap(slots) {
  let span = 0, start = 0, crowded = 0, peak = 0, tightest = 0;
  function finish(end) {
    if (!crowded) return;
    peak = Math.max(peak, crowded);
    // On rightward sweeps the leftmost branch turns last. Reverse that
    // order for leftward sweeps so neighboring curves never cross.
    const sign = Math.sign(slots[start].upper - slots[start].from);
    const step = sign * 0.25 / Math.max(1, crowded);
    for (let i = start; i < end; i++) {
      slots[i].bias = step * (crowded - 2*slots[i].turn);
    }
  }
  for (const [i,slot] of slots.entries()) {
    slot.from = slot.source.lower + slot.port;
    slot.bias = 0;
    const lo = Math.min(slot.from, slot.upper), hi = Math.max(slot.from, slot.upper);
    span = Math.max(span, hi-lo);
    const prev = slots[i-1];
    if (prev) {
      const overlap = Math.min(hi, Math.max(prev.from, prev.upper)) - Math.max(lo, Math.min(prev.from, prev.upper));
      if (overlap <= 0) {
        finish(i);
        start = i;
        crowded = 0;
      } else {
        // Give the tighter end more weight. Ramp up to one extra
        // lane for a long overlap so small slider steps stay smooth.
        const atStart = slot.from - prev.from, atEnd = slot.upper - prev.upper;
        // Independent stems need room to turn even if they are only
        // close at one end. Children of the same stem can fan out there.
        if (atStart > 0) {
          const gap = Math.max(wildwoodLane, Math.min(atStart,atEnd));
          tightest = Math.max(tightest, overlap/gap);
        }
        const separation = (atStart + atEnd + 2*Math.min(atStart,atEnd))/4;
        crowded += Math.min(1, Math.max(0, (overlap - 1.4*separation - 6)/160));
      }
    }
    slot.turn = crowded;
  }
  finish(slots.length);
  const gap = 28 + Math.min(110, Math.sqrt(span)*1.18);
  return Math.max(gap, 24 + peak * 19, 18 + Math.min(60, tightest*10));
}

function routeWildwoodRows(rows, width, padding, stemLength) {
  const starts = [];
  for (const row of rows) {
    // Leave the birth-year ordering and the measured card edges intact.
    const shown = row.slots.filter(s => s.show);
    const oldest = Math.min(...shown.map(s => s.block.year));
    for (const slot of shown) slot.offsetY = 1.5 * (slot.block.year - oldest);
    row.above = Math.max(...shown.map(s => s.block.above - s.offsetY));
    row.below = Math.max(...shown.map(s => s.block.below + s.offsetY));
    for (const [i,slot] of row.slots.entries()) {
      slot.upper = slot.x + slot.entry;
      slot.lower = slot.x;
      if (slot.show) continue;
      slot.left = row.slots[i-1];
      slot.right = row.slots[i+1];
      slot.limit = width;
      if (slot.source.show || slot.source.next.length > 1) starts.push(slot);
    }
  }
  // Recheck the room for each turn after the passing stems have moved.
  // The last pass sets the heights and biases for the final endpoints.
  let bottom;
  for (let pass = 0; pass <= 2; pass++) {
    bottom = padding;
    for (const row of rows) {
      const top = bottom + (row === rows[0] ? 0 : wildwoodForkGap(row.slots));
      row.center = top + row.above;
      bottom = row.center + row.below;
      for (const slot of row.slots) {
        slot.top = top-6;
        slot.bottom = bottom + stemLength;
      }
    }
    if (!starts.length) break;
    if (pass < 2) straightenWildwoodRows(starts);
  }
  return bottom;
}

function wildwoodTree(blocks, root, padding, {birthYears = new Map(), rounded, diagonal}, widthPercent = 100) {
  wildwoodHints(blocks, root, birthYears);
  // Budget a landscape canvas from measured card area, including room
  // for stems. Avoid stretching a narrow tree to fill the whole budget.
  const area = blocks.reduce((sum,b) => sum + (b.width + wildwoodGap)*(b.above + b.below + 48), 0);
  const limit = Math.sqrt(area * 4.2);
  const measured = wildwoodRows(root, limit, measureWildwoodRow);
  const widest = Math.max(...measured.map(row => row.width));
  const naturalWidth = Math.max(widest, Math.min(limit, widest * 1.15));
  // A lone household has no branches to spread, even as a separate
  // panel alongside a larger tree.
  const scale = blocks.length === 1 ? 1 : widthPercent/100;
  const minimum = Math.max(...blocks.map(block => block.width + wildwoodGap));
  const width = Math.max(minimum, (naturalWidth + 2*padding)*scale - 2*padding);
  const reserve = Math.max(0, Math.min(width/5, naturalWidth-width));
  const rows = wildwoodRows(root, Math.min(naturalWidth, width),
    (pending, limit) => chooseWildwoodDecade(pending, limit, reserve));
  spaceWildwoodRows(rows, width, naturalWidth);
  const bottom = routeWildwoodRows(rows, width, padding, rounded && !diagonal ? 12 : 6);
  const position = new Map(), wires = [], joints = [], couples = [];
  function stem(route, x1, y1, x2, y2, through = false, bias = 0) {
    if (x1 === x2 && y1 === y2) return;
    const wire = {route,kind:'descent',flow:true,through,bias,x1,y1,x2,y2};
    wires.push(wire);
    return wire;
  }
  const strips = [];
  for (const {slots, center} of rows) {
    const incoming = [], passing = [];
    strips.push(incoming,passing);
    for (const slot of slots) {
      const {block, source, entry} = slot;
      const x = padding + slot.x, top = slot.top + 6;
      if (source) {
        const from = padding + slot.from;
        const wire = stem(block.incoming,from,source.bottom,slot.show ? x+entry : padding+slot.upper,slot.top,false,slot.bias);
        if (slot.show) wire.children = [block.entry];
        incoming.push(wire);
        if (source.through && source.next.length === 1) joinWildwoodStems(source.through,wire,source);
      }
      if (!slot.show) {
        slot.through = stem(block.incoming,padding+slot.upper,slot.top,padding+slot.lower,slot.bottom,true);
        passing.push(slot.through);
        joinWildwoodStems(incoming.at(-1),slot.through,slot);
        continue;
      }
      const y = center + slot.offsetY;
      if (source) stem({parents:block.incoming.parents,children:[block.entry]},x+entry,top-6,x+entry,y);
      for (const [id,offset] of block.offsets) position.set(id, {x:x+offset,y,rowEdge:top});
      for (const pair of block.pairs) {
        couples.push([pair.a,pair.b,y]);
        wires.push({route:pair,kind:'union',x1:position.get(pair.a).x,y1:y,x2:position.get(pair.b).x,y2:y});
      }
      for (const group of block.groups) {
        const start = x+group.port;
        if (group.partner) joints.push({cx:start,cy:y,route:group.family});
        stem(group.family,start,group.label ? y+8 : y,start,slot.bottom);
      }
    }
    fanWildwoodForks(incoming, joints);
  }
  spaceWildwoodCurves(strips);
  return {width:width+2*padding,height:bottom+padding,position,wires,joints,couples};
}

// Start both halves of a bend on the same tangent. At a tight corner
// a passing stem can round the turn in the open space beside the card.
function joinWildwoodStems(a,b,slot) {
  const dx = a.x2-a.x1, next = b.x2-b.x1;
  const dy = a.y2-a.y1, height = b.y2-b.y1;
  const first = Math.hypot(dx,dy), second = Math.hypot(next,height);
  const aim = (dx*second+next*first)/(dy*second+height*first);
  if (!aim) return;
  const sign = Math.sign(aim);
  const room = (wire, distance, end) => {
    if (!wire.through) return Math.max(0,sign*distance/2);
    const toward = end ? -sign : sign;
    const adjacent = toward > 0 ? slot.right : slot.left;
    const x = end ? slot.lower : slot.upper;
    const edge = toward > 0 ? slot.limit : 0;
    const limit = (adjacent ? adjacent.x - toward*adjacent.width/2 : edge) - toward*10;
    return Math.min(Math.max(0,(limit-x)*toward),Math.max(0,sign*distance)/2+24);
  };
  const slope = sign*Math.min(Math.abs(aim),room(a,dx,true)/(dy*(1/3-a.bias)),
    room(b,next,false)/(height*(1/3+b.bias)));
  if (slope) a.exit = b.enter = {slope};
}

// Branches with a common origin should fan apart immediately. Give
// the farthest child the widest departure angle on each side.
function fanWildwoodForks(wires, joints) {
  for (let i = 0; i < wires.length;) {
    const x = wires[i].x1;
    let end = i+1;
    while (end < wires.length && wires[end].x1 === x) end++;
    if (end === i+1) {
      i = end;
      continue;
    }
    // Mark the actual split, which may be several rows past the parents.
    joints.push({cx:x,cy:wires[i].y1,route:wires[i].route});
    for (const sign of [-1,1]) {
      const side = wires.slice(i,end).filter(w => (w.x2-x)*sign > 0);
      if (sign < 0) side.reverse();
      const neighbor = sign < 0 ? wires[i-1] : wires[end];
      const room = neighbor ? Math.max(0,Math.abs(neighbor.x1-x)-14)/2 : Infinity;
      for (const [n,wire] of side.entries()) {
        const share = (n+1)/side.length;
        const reach = Math.min(Math.abs(x-wire.x2)/2,room,wire.y2-wire.y1);
        const offset = reach * share*share;
        wire.enter = {slope:sign*offset/((wire.y2-wire.y1)*(1/3+wire.bias))};
      }
    }
    i = end;
  }
}

function spaceWildwoodCurves(strips) {
  // Across a strip, the starts and ends are already in branch order.
  // Limit a tangent if a control would encroach on a neighboring lane.
  // Both halves of a join share one slope. Restoring a vertical tangent
  // can affect the next strip, but each slope can be reset only once.
  const control = (wire,key) => (wire[key]?.slope || 0)*(wire.y2-wire.y1)*
    (wire.bias + (key === 'enter' ? 1/3 : -1/3));
  let changed;
  do {
    changed = false;
    for (const wires of strips) for (let i = 1; i < wires.length; i++) {
      const a = wires[i-1], b = wires[i];
      for (const key of ['enter','exit']) {
        const left = control(a,key), right = control(b,key);
        const gap = key === 'enter' ? b.x1-a.x1 : b.x2-a.x2;
        if (gap + right - left >= Math.min(14,gap)) continue;
        if (left > 0) a[key].slope = 0;
        if (right < 0) b[key].slope = 0;
        changed = true;
      }
    }
  } while (changed);
  for (const wires of strips) for (const wire of wires) {
    wire.ax = wire.x1 + control(wire,'enter');
    wire.bx = wire.x2 + control(wire,'exit');
  }
}

function drawWildwoodBranches(panel, wires, rounded, diagonal) {
  for (const {route,children,kind,cut,ax,bx,bias=0,x1,y1,x2,y2} of wires) {
    if (rounded && kind === 'union' && !cut) continue; // Drawn by the couple's arch.
    if (rounded && !diagonal && ax !== undefined && (x1 !== x2 || ax !== x1 || bx !== x2)) {
      const dy = y2-y1;
      const d = 'M'+x1+' '+y1+'C'+ax+' '+(y1+dy*(1/3+bias))+' '+bx+' '+(y2+dy*(bias-1/3))+' '+x2+' '+y2;
      panel.append(treeConnection(treeSvgElement('path',{class:'link rounded descent',d}),route,children));
    } else panel.append(treeConnection(treeSvgElement('line',{class:'link '+kind,x1,y1,x2,y2}),route,children));
  }
}

// In a network, each intervening row has its own zero-height relay.
// Keep the whole stem vertical if one column can reach both ends without
// passing through a card or changing the order of neighboring stems.
function alignWildwoodRelays(routes, rows, order, position, cards, partners) {
  const x = id => position.get(id).x;
  const half = id => cards.get(id).width/2;
  const passing = id => cards.get(id)?.height === 0;
  const onward = new Map();
  for (const route of routes) {
    if (route.parents.length === 1 && passing(route.parents[0])) onward.set(route.parents[0],route);
  }
  for (const route of routes) {
    const [a,b] = route.parents;
    if (!cards.has(a) || passing(a) || route.children.length !== 1 || !passing(route.children[0])) continue;
    let low = x(a)-half(a)+8, high = x(a)+half(a)-8;
    if (b) {
      if (!partners.get(a)?.has(b) || Math.abs(order.get(a)-order.get(b)) !== 1) continue;
      const [left,right] = x(a) < x(b) ? [a,b] : [b,a];
      low = x(left)+half(left)+5;
      high = x(right)-half(right)-5;
    }
    const center = (low+high)/2;
    const run = [];
    let next = route;
    while (next.children.length === 1 && onward.has(next.children[0])) {
      const id = next.children[0];
      run.push(id);
      next = onward.get(id);
      const row = rows.get(next.level), i = order.get(id);
      const left = row[i-1], right = row[i+1];
      // As in row packing, reserve 20px between passing stems.
      if (left) low = Math.max(low, x(left) + (passing(left) ? 20 : half(left)+12));
      if (right) high = Math.min(high, x(right) - (passing(right) ? 20 : half(right)+12));
    }
    const targets = next.children.map(x);
    const reach = targets.length === 1 ? Math.max(0, half(next.children[0])-8) : 0;
    low = Math.max(low, Math.min(...targets)-reach);
    high = Math.min(high, Math.max(...targets)+reach);
    if (low > high) continue;
    const column = Math.max(low, Math.min(high,center));
    for (const id of run) position.get(id).x = column;
  }
}

// A household with ancestors on both sides can be reached by several
// paths. Estimate its year once and keep it younger than every parent.
function wildwoodFamilyYears(groups, years = new Map()) {
  const generation = 27;
  for (const group of groups.slice().reverse()) {
    group.year = years.get(group.entry) ?? Array.from(group.ids,id => years.get(id)).find(Number.isFinite);
    if (group.year === undefined) {
      const children = [...group.children].map(child => child.year).filter(Number.isFinite);
      if (children.length) group.year = Math.min(...children)-generation;
    }
  }
  const dated = groups.find(g => g.year !== undefined);
  const origin = dated ? dated.year - dated.level*generation : 0;
  for (const group of groups) {
    const parent = Math.max(...Array.from(group.parents,g => g.year));
    group.year ??= group.parents.size ? parent + generation : origin + group.level*generation;
    group.year = Math.max(parent+1,group.year);
  }
}

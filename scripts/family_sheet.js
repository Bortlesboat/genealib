// A family is the indivisible unit on the page. Visit descendants together
// even if the GEDCOM lists its families in a different order.
function familySheetGroups(groups, name, archive, records) {
  const parents = new Map(), children = new Set();
  for (const family of groups) {
    for (const id of family.adults) {
      if (!parents.has(id)) parents.set(id, []);
      parents.get(id).push(family);
    }
    for (const id of family.kids) children.add(id);
  }
  const roots = groups.filter(f => !f.adults.some(id => children.has(id)));
  const pending = [...roots, ...groups].reverse(), visited = new Set(), order = [];
  // Start at roots, then cover loops and disconnected households.
  while (pending.length) {
    const family = pending.pop();
    if (visited.has(family)) continue;
    visited.add(family);
    order.push(family);
    for (const id of family.kids.slice().reverse()) {
      for (const next of (parents.get(id) || []).slice().reverse()) pending.push(next);
    }
  }

  const years = new Map(), membership = new Map();
  for (const {owner,tag,rawDate} of archive?.events || []) {
    if (tag !== 'BIRT' && tag !== 'DEAT') continue;
    // Only abbreviate dates with a single known or approximate year.
    const match = /^(?:(ABT|CAL|EST) )?(?:(?:\d{1,2} )?(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) )?(\d{3,4})$/.exec(rawDate);
    if (!match) continue;
    if (!years.has(owner)) years.set(owner, {});
    years.get(owner)[tag] ??= (match[1] ? '≈' : '') + match[2];
  }
  for (const [index, group] of order.entries()) {
    for (const id of [...group.adults,...group.kids]) {
      if (!membership.has(id)) membership.set(id, []);
      membership.get(id).push(index + 1);
    }
  }
  return order.map(({adults,kids,index:familyIndex},index) => {
    const number = index + 1;
    function row(id, adult) {
      const other = membership.get(id).filter(n => n !== number).map(n => String(n).padStart(2,'0'));
      const {BIRT, DEAT} = years.get(id) || {};
      const dates = BIRT && DEAT ? BIRT + '–' + DEAT : BIRT || (DEAT ? '†' + DEAT : '');
      const role = adult && records?.[familyIndex]?.contribution;
      return {id, adult, name:role ? name(id)+' ('+ui(role)+')' : name(id), dates, refs:other.length ? '→ ' + other.join(', ') : ''};
    }
    return {number, rows:[...adults.map(id => row(id,adults.length + kids.length > 1)), ...kids.map(id => row(id,false))]};
  });
}

// Measure in ems. Search portrait and landscape for the largest type that
// fits whole households in contiguous columns. A long label may wrap within its row.
function planFamilySheet(groups, paper, measure) {
  if (!groups.length) throw new Error('Empty family sheet');
  const margin = 18, top = 51, gap = 8;
  const lineHeight = 1.13, inset = .17, separation = .37;
  const badge = Math.max(1.9, measure(String(groups.length)) * .85 + .6);
  const prepared = groups.map(group => ({...group, rows:group.rows.map(row => ({
    ...row, tail:(row.dates ? measure(row.dates)*.8 + .65 : 0) + (row.refs ? measure(row.refs)*.86 + .6 : 0)
  }))}));
  let best;
  for (const orientation of ['portrait','landscape']) {
    const {width,height} = printPageSize(paper,orientation);
    const available = height - top - margin;
    for (let count=1; count<=Math.min(groups.length,12); count++) {
      const column = (width - 2*margin + gap)/count - gap;
      function fit(size) {
        const columns = [];
        let stack, y=0;
        for (const group of prepared) {
          let h = inset;
          const rows = [];
          for (const row of group.rows) {
            const space = column/size - badge - .8 - row.tail;
            if (space < 3) return;
            let lines = [row.name];
            if (measure(row.name) > space * 1.08) {
              lines = [];
              for (const word of row.name.split(/\s+/)) {
                const next = lines.length ? lines.at(-1) + ' ' + word : word;
                if (lines.length && measure(next) <= space * 1.05) lines[lines.length-1] = next;
                else lines.push(word);
              }
            }
            const rowHeight = lineHeight*lines.length;
            rows.push({...row,lines,space,offset:h,height:rowHeight});
            h += rowHeight;
          }
          const block = (h + inset)*size;
          if (block > available) return;
          if (!stack || y + block > available) {
            if (columns.length === count) return;
            stack = [];
            columns.push(stack);
            y = 0;
          }
          stack.push({number:group.number, rows, height:block});
          y += block + size*separation;
        }
        return {columns, column, size, orientation, width, height, top, margin, gap, badge, lineHeight};
      }
      let lo = best?.size || 0, hi = 14;
      if (lo >= hi || (lo && !fit(lo))) continue;
      for (let pass=0; pass<12; pass++) {
        const size = (lo + hi)/2;
        const plan = fit(size);
        if (plan) { lo = size; best = plan; }
        else hi = size;
      }
    }
  }
  if (!best) throw new Error('Family sheet too large');
  return best;
}

function drawFamilySheet(plan, title, total, measure) {
  const {width,height,margin,top,size,column,columns,badge,gap,lineHeight}=plan;
  const ink='#18352d', green='#205b49', muted='#405e55', stroke='#86a99b';
  const sheet = treeSvgElement('svg',{viewBox:'0 0 '+width+' '+height, width,height,
    'font-family':'tree-sans',role:'img','aria-label':title});
  const box = (x,y,w,h,fill,r=0) => sheet.append(treeSvgElement('rect',{x,y,width:w,height:h,fill,rx:r}));
  function line(x1,y1,x2,y2) {
    sheet.append(treeSvgElement('line',{x1,y1,x2,y2,stroke,'stroke-width':.55}));
  }
  function text(value,x,y,pt,fill,space=Infinity) {
    const font = Math.min(pt,space/measure(value));
    sheet.append(treeSvgElement('text',{x,y,'font-size':font,fill},value));
  }
  const families = columns.flat().filter(group => group.rows.length>1).length;
  const count = countLabel(total,'person') + (families ? ', '+countLabel(families,'family') : '');
  const countWidth=measure(count)*9;
  const content = width-2*margin;
  text(title,margin,margin+9,14,ink,content-countWidth-16);
  text(count,width-margin-countWidth,margin+9,9,green);
  text(ui('Shading marks adults. Branches lead to children. Arrows link family numbers.'),margin,margin+22,8,muted,content);
  line(margin,top-5,width-margin,top-5);

  for (const [i,stack] of columns.entries()) {
    const x = margin + i*(column+gap), rail=x+badge*size/2;
    const label = x+(badge+.36)*size;
    const empty = height-margin-top-stack.reduce((sum,g)=>sum+g.height,0);
    const spacing = Math.min(size*1.5, empty/Math.max(1,stack.length-1));
    let y = top;
    for (const group of stack) {
      const adults = group.rows.filter(r=>r.adult);
      const shaded = adults.length ? adults.at(-1).offset + adults.at(-1).height + .13 : 0;
      if (shaded) box(x,y,column,shaded*size,'#e7f1e9',size*.2);
      const number=String(group.number).padStart(2,'0');
      const badgeHeight = (shaded || 1.31)*size;
      box(x,y,badge*size,badgeHeight,green,size*.18);
      text(number,rail-measure(number)*size*.415,y+badgeHeight/2+.31*size,.83*size,'#ffffff');
      let last=y+badgeHeight;
      for (const row of group.rows) {
        const center=y+(row.offset + .56)*size;
        if (!row.adult && center>last) {
          line(rail,last,rail,center);
          line(rail,center,label-size*.28,center);
          last=center;
        }
        for (const [n,part] of row.lines.entries()) {
          const indent = n ? .55 : 0;
          text(part,label+indent*size,y+(row.offset+.9+lineHeight*n)*size,size,ink,(row.space-indent)*size);
        }
        let right=x+column-.38*size;
        if (row.refs) {
          right-=measure(row.refs)*size*.86;
          text(row.refs,right,center+.31*size,size*.86,green);
          right-=size*.6;
        }
        if (row.dates) text(row.dates,right-measure(row.dates)*size*.8,center+.29*size,size*.8,muted);
      }
      y+=group.height+spacing;
    }
  }
  return sheet;
}

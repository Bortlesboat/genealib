// Compose the preview and the export from the same small set of public
// fields. No profile markup, GEDCOM identifiers or original URLs are needed.
function shareDrawing(spec) {
  const {title,subtitle,note,mode,people,ends,me,network,columns,groups,records,summary} = spec;
  const make = treeSvgElement, paper = '#faf8f1', ink = '#103f33', green = '#185b47';
  const colors = [['#dceefa','#195783'],['#ceecdf','#006451'],['#fae7d4','#943910'],['#eee1f6','#71467c']];
  const width = 864, pad = 36, span = width-2*pad;
  const svg = make('svg',{'font-family':'Inter, sans-serif',role:'img','aria-label':title});
  const context = document.createElement('canvas').getContext('2d');
  function wrap(value,size,weight,max) {
    if (!value) return [];
    context.font = weight+' '+size+'px Inter, sans-serif';
    const fits = word => context.measureText(word).width <= max-3;
    const lines = [];
    for (const paragraph of value.trim().split('\n')) {
      let line = '';
      for (let word of paragraph.split(/\s+/)) {
        if (line && !fits(line+' '+word)) {
          lines.push(line);
          line = '';
        }
        if (!fits(word)) {
          let part = '';
          for (const char of word) {
            if (part && !fits(part+char)) {
              lines.push(part);
              part = '';
            }
            part += char;
          }
          word = part;
        }
        line += (line ? ' ' : '') + word;
      }
      lines.push(line);
    }
    return lines;
  }
  function text(parent,x,y,value,size,weight=450,fill=ink,anchor='start') {
    parent.append(make('text',{x,y,fill,'font-size':size,'font-weight':weight,'text-anchor':anchor},value));
  }
  function block(parent,x,y,value,size,weight,max,fill=ink,anchor='start') {
    for (const line of wrap(value,size,weight,max)) {
      text(parent,x,y+size,line,size,weight,fill,anchor);
      y += size*1.25;
    }
    return y;
  }
  function rect(parent,x,y,width,height,fill,stroke='none',rx=10) {
    parent.append(make('rect',{x,y,width,height,fill,stroke,rx,'stroke-width':1.5}));
  }
  function image(parent,href,x,y,width,height) {
    parent.append(make('image',{x,y,width,height,href,preserveAspectRatio:'xMidYMid meet'}));
  }
  function wire(parent,d,gap=false) {
    parent.append(make('path',{d,stroke:green,'stroke-width':2.4,fill:'none','stroke-dasharray':gap?'8 6':'none'}));
  }
  const brand = make('g',{transform:'translate('+(width-pad-150)+' 22)'});
  wire(brand,'M4 4V12H22V4M13 12V20');
  for (const [cx,cy] of [[4,4],[22,4],[13,20]]) brand.append(make('circle',{cx,cy,r:4,fill:green}));
  text(brand,150,18,'genealib.com',18,750,green,'end');
  svg.append(brand);
  let y = block(svg,pad,49,title,43,750,span);
  if (subtitle) y = block(svg,pad,y+8,subtitle,21,450,span);
  y += 30;

  const accents = new Map();
  if (groups?.length) {
    const cols = Math.min(4,groups.length), w = (span+10)/cols-10;
    for (let row=0; row<groups.length; row+=cols) {
      let bottom = y;
      const boxes = [];
      for (const [i,group] of groups.slice(row,row+cols).entries()) {
        const [bg,fg] = colors[(row+i)%colors.length];
        for (const id of group.roots) accents.set(id,[bg,fg]);
        const x = pad + i*(w+10), tile = make('g');
        const size = cols > 2 ? 15 : 17;
        const end = block(tile,x+14,y+35,group.label,size,620,w-28,fg);
        text(tile,x+14,y+26,countLabel(group.routes.length,'path'),17,760,fg);
        bottom = Math.max(bottom,end+12);
        boxes.push({x,bg,tile});
      }
      for (const {x,bg,tile} of boxes) {
        rect(svg,x,y,w,bottom-y,bg);
        svg.append(tile);
      }
      y = bottom+10;
    }
    y += 8;
  }

  function card(id,w,size,common=false) {
    const {name,detail,photo} = people.get(id);
    const accent = accents.get(id);
    const [bg,border,fg=border] = common ? accent || ['#e7f0e5',green,ink]
      : me === id ? ['#ffecdb','#bb511c','#943910']
      : ends.includes(id) ? ['#104938','#104938','#ffffff'] : ['#fffefa','#91ad9f',ink];
    const thumb = photo ? Math.round(size*2.7) : 0;
    const stack = thumb && w-thumb-32 < size*5;
    const top = stack ? thumb*1.25+8 : 0;
    const max = w - (stack || w < 140 ? 14 : thumb ? thumb+32 : 28), small = Math.round(size*.72);
    const names = wrap(name,size,700,max), notes = wrap(detail,small,450,max);
    const height = names.length*size*1.18 + notes.length*small*1.25 + (notes.length ? 6 : 0);
    return {h:Math.ceil(Math.max(size*3.6,top+height+24,thumb*1.25+14)),draw(h) {
      const node = make('g');
      if (spec.editable.has(id)) node.dataset.cardIndex = spec.editable.get(id);
      rect(node,-w/2,-h/2,w,h,bg,border);
      if (stack) image(node,photo,-thumb/2,-(height+top)/2,thumb,thumb*1.25);
      else if (photo) image(node,photo,-w/2+10,-thumb*.625,thumb,thumb*1.25);
      const x = thumb && !stack ? -w/2+thumb+20 : 0, anchor = x ? 'start':'middle';
      let baseline = (top-height)/2 + size*.92;
      for (const line of names) {
        text(node,x,baseline,line,size,700,fg,anchor);
        baseline += size*1.18;
      }
      baseline += 6 - (size-small)*.92;
      for (const line of notes) {
        text(node,x,baseline,line,small,450,fg,anchor);
        baseline += small*1.25;
      }
      return node;
    }};
  }

  if (columns) {
    // Pack common prefixes together. Number generations by actual edge
    // length, including any documented gaps between known relatives.
    const {roots,lines,partners} = columns, tree = {children:[],depth:0};
    for (const [j,line] of lines.entries()) {
      let parent = tree;
      for (const [i,id] of line.entries()) {
        const partner = partners[j][i];
        let node = parent.children.find(n => n.id === id && n.partner === partner);
        if (!node) {
          const step = shareStep(spec.graph,parent.id || roots[0],id);
          node = {id,partner,children:[],depth:parent.depth+step,step};
          parent.children.push(node);
        }
        parent = node;
      }
    }
    const rows = new Map(), gutter = 42, gap = 26;
    const n = Math.max(2,lines.length,roots.length);
    const w = (span-gutter+gap)/n-gap, size = n === 2 ? 23 : 19;
    let leaf = 0;
    function pack(node) {
      if (node.children.length) {
        node.children.forEach(pack);
        node.x = (node.children[0].x+node.children.at(-1).x)/2;
      } else node.x = leaf++;
      if (node === tree) return;
      const pair = node.partner ? [node.id,node.partner] : [node.id];
      node.cards = pair.map(id => node.partner ? card(id,(w-16)/2,n === 2 ? 17 : 14) : card(id,w,size));
      rows.set(node.depth,Math.max(...node.cards.map(c => c.h),rows.get(node.depth) || 0));
    }
    pack(tree);
    const middle = (width+gutter)/2;
    const rootCards = roots.map(id => card(id,w,size,true));
    const top = Math.max(...rootCards.map(c => c.h));
    const edges = make('g');
    svg.append(edges);
    function place(c,h,x,cy) {
      const node = c.draw(h);
      node.setAttribute('transform','translate('+x+' '+cy+')');
      svg.append(node);
    }
    for (const [i,c] of rootCards.entries()) place(c,top,middle+(i-(roots.length-1)/2)*(w+gap),y+top/2);
    if (roots.length > 1) wire(edges,'M'+(middle-(w+gap)/2)+' '+(y+top/2)+'h'+(w+gap));
    tree.bottom = y+(roots.length > 1 ? top/2 : top);
    tree.cx = middle;
    y += top;
    const levels = new Map();
    for (const [depth,h] of [...rows].sort(([a],[b]) => a-b)) {
      y += 30;
      levels.set(depth,y);
      const cx = pad+13, cy = y+h/2;
      svg.append(make('circle',{cx,cy,r:16,fill:'#ebe9de'}));
      text(svg,cx,cy+6,depth,16,650,green,'middle');
      y += h;
    }
    function descend(parent) {
      for (const node of parent.children) {
        const h = rows.get(node.depth), start = levels.get(node.depth);
        node.cx = middle+(node.x-(leaf-1)/2)*(w+gap);
        const offset = node.partner ? (w+16)/4 : 0;
        node.bottom = start+(node.partner ? h/2 : h);
        wire(edges,'M'+parent.cx+' '+parent.bottom+'V'+(start-15)+'H'+(node.cx-offset)+'V'+start,node.step>1);
        if (node.partner) wire(edges,'M'+(node.cx-offset)+' '+node.bottom+'h'+(offset*2));
        node.cards.forEach((c,i) => place(c,h,node.cx+(i ? offset : -offset),start+h/2));
        descend(node);
      }
    }
    descend(tree);
  }

  if (network) {
    const cards = new Map();
    for (const id of network.people) {
      if (!people.has(id)) continue;
      const c = card(id,234,17,network.common.has(id));
      cards.set(id,c.draw(c.h));
    }
    // Ancestor columns use treeWidth. The standard layout keeps its rows
    // and changes the space between households and partners instead.
    const diagram = renderComparison(network,ends[0],ends[1],cards,null,'',spec.graph.partners,null,
      {treeWidth:spec.treeWidth,spacing:spec.treeWidth/100,junctionDots:true});
    const w = Number(diagram.getAttribute('width')), h = Number(diagram.getAttribute('height'));
    const scale = Math.min(span/w,1.35);
    const panel = make('g',{transform:'translate('+((width-w*scale)/2)+' '+y+') scale('+scale+')'});
    for (const link of diagram.querySelectorAll('.link,.bridge-gap')) {
      const gap = link.classList.contains('bridge-gap');
      link.setAttribute('stroke',gap ? paper : green);
      link.setAttribute('stroke-width',gap ? 8 : 2);
      link.setAttribute('fill','none');
      if (link.classList.contains('grandparent')) link.setAttribute('stroke-dasharray','7 5');
    }
    for (const dot of diagram.querySelectorAll('.joint')) dot.setAttribute('fill',green);
    for (const node of diagram.querySelectorAll('*')) {
      for (const key of node.getAttributeNames()) if (/^(class$|id$|data-)/.test(key) && key !== 'data-card-index') node.removeAttribute(key);
    }
    panel.append(...diagram.childNodes);
    svg.append(panel);
    y += h*scale;
  }

  for (const row of records || []) {
    const x = row.photos.length ? pad+215 : pad;
    const end = block(svg,x,y,row.heading,17,650,width-pad-x,green);
    let next = block(svg,x,end+5,row.name,26,720,width-pad-x);
    next = block(svg,x,next+6,row.description,20,450,width-pad-x);
    next = block(svg,x,next+6,row.citation,16,470,width-pad-x,'#4e695e');
    const height = Math.max(row.photos.length ? 152 : 0,next-y);
    row.photos.forEach((photo,i) => {
      const w = 196/row.photos.length;
      image(svg,photo,pad+i*w,y+(height-152)/2,w-8,152);
    });
    y += height+32;
  }
  if (summary) {
    const box = make('g');
    const end = block(box,width/2,y+26,summary,22,670,span-36,ink,'middle');
    rect(svg,pad,y+12,span,end-y+4,mode === 'records' ? '#fae7d4' : '#e8efe4');
    svg.append(box);
    y = end+16;
  }
  if (note) y = block(svg,pad,y+24,note,15,450,span,'#496558');
  const height = Math.ceil(y+32);
  svg.prepend(make('rect',{width,height,fill:paper}));
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  svg.setAttribute('width',width);
  svg.setAttribute('height',height);
  return svg;
}

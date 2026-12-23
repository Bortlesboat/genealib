// All file-supplied text goes through text nodes. Imported links use only
// local fragments or object URLs for files selected in the same import.
function htmlElement(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function localLink(label, target, className) {
  const link = htmlElement('a',label,className);
  link.href = '#' + target;
  return link;
}

// Only the verified samples use these credit labels. Keep the source title,
// artist, licence links and original export attribution intact.
function demoCredit(ref) {
  if (viewerLanguage === 'en') return ref;
  return ref.split(' / ').map(part => {
    const dated = /^(.+), (\d+)th century$/.exec(part);
    if (!dated) return ui(part);
    return ui(dated[1]) + ', ' + centuryLabel(Number(dated[2])).replace(/^./,c => c.toLowerCase());
  }).join(' / ');
}

function photoFigure(item, original = false, inline = false) {
  const figure = htmlElement('figure'), caption = htmlElement('figcaption');
  const documentFile = item.pdf || item.downloadOnly;
  const title = item.title || ui(documentFile || item.role === 'document' ? 'Document'
    : item.role === 'arms' ? 'Coat of arms' : 'Photograph');
  if (item.url && !documentFile) {
    const image = htmlElement('img');
    image.alt = title;
    if (!original) image.loading = 'lazy';
    image.src = !original && item.preview && !item.crop ? item.preview : item.url;
    if (original) figure.append(image);
    else {
      const link = localLink('',item.id);
      link.dataset.photo = item.id;
      link.append(image);
      figure.append(link);
    }
  }
  if (original) caption.append(htmlElement('h2',title),htmlElement('p','','photo-context'));
  else caption.append(title);
  if (item.caption) caption.append(htmlElement('p',item.caption));
  // Keep long archive credits in the photo dialog and in export metadata.
  if (item.demo && !inline) {
    figure.classList.add('demo-portrait');
    const credits = htmlElement('p','','photo-sources');
    for (const part of item.refs.map(demoCredit).join(' – ').split(/(https:\/\/\S+)/)) {
      if (part.startsWith('https://')) {
        const link = htmlElement('a',part.startsWith('https://commons.wikimedia.org/')
          ? ui('View original on Wikimedia Commons') : part);
        link.href = part;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        credits.append(link);
      } else credits.append(part);
    }
    caption.append(credits);
  } else if (!item.demo && item.refs.length) caption.append(htmlElement('p',item.refs.join(' – '),'photo-sources'));
  if (!item.url) caption.append(htmlElement('small',ui(' – File unavailable')));
  else if (!item.demo && (documentFile || original)) {
    if (item.pdf) {
      const pdf = htmlElement('a','PDF');
      pdf.href = item.url;
      pdf.target = '_blank';
      pdf.rel = 'noopener noreferrer';
      caption.append(' – ',pdf);
    }
    const download = htmlElement('a',ui('Download original') + (item.downloadOnly ? ' ('+item.downloadOnly.toUpperCase()+')' : ''));
    download.href = item.url;
    download.download = item.filename;
    const action = htmlElement('span',' – ','card-action');
    action.append(download);
    caption.append(action);
  }
  figure.append(caption);
  return figure;
}

// A scan may illustrate several claims. Keep every citation and display the
// same scan once per panel. A different crop, caption or file is a new figure.
function uniqueFigures() {
  const shown = new Set();
  return item => {
    if (!item.url) return true;
    const key = JSON.stringify([item.url,item.crop,item.title,item.caption,item.refs]);
    if (shown.has(key)) return false;
    shown.add(key);
    return true;
  };
}

function hasBiography(record) {
  return record.notes.length || record.media.some(item => !item.profileOnly);
}

function addNotes(container, notes, include = uniqueFigures()) {
  for (const note of notes) {
    const p = htmlElement('p',note.text,'description');
    if (note.refs.length) p.append(htmlElement('small',note.refs.join(' – ')));
    const figures = note.media.filter(include);
    if (!figures.length) { container.append(p); continue; }
    const row = htmlElement('div','','illustrated-note'), images = htmlElement('div','','note-photos');
    for (const item of figures) images.append(photoFigure(item,false,true));
    row.append(p,images);
    container.append(row);
  }
}

function addDetails(record, title, body, id) {
  const group = htmlElement('details');
  group.id = id;
  const include = uniqueFigures();
  addNotes(body,record.notes,include);
  const attachments = record.media.filter(item => !item.profileOnly && include(item));
  if (attachments.length) {
    const gallery = htmlElement('div','','photos');
    for (const item of attachments) gallery.append(photoFigure(item));
    body.append(gallery);
  }
  group.append(htmlElement('summary',title),body);
  return group;
}

function renderGroups(tree) {
  const people = namedPeopleFirst(tree.people, person => person.name);
  const names = new Map(people.map(person => [person.id,person.name]));
  const profiles = document.getElementById('biographies');
  const groups = document.getElementById('groups');
  const expanded = Array.from(document.querySelectorAll('#archive-details details[open][id]'), node => node.id);
  profiles.replaceChildren(profiles.querySelector('summary'));
  groups.replaceChildren(groups.querySelector('summary'));
  document.getElementById('collections').replaceChildren();
  const unlinked = new Set(names.keys());
  for (const person of people) {
    if (!hasBiography(person)) continue;
    const profile = addDetails(person,person.name,htmlElement('div'),'profile-'+person.id);
    profile.dataset.person = person.id;
    profiles.append(profile);
  }
  for (const family of tree.families) {
    const partners = namedPeopleFirst(family.partners, id => names.get(id));
    const children = namedPeopleFirst(family.children, id => names.get(id));
    const title = uiNames((partners.length ? partners : children).map(id => names.get(id)));
    const body = htmlElement('div');
    for (const fact of family.facts) body.append(htmlElement('p',fact));
    for (const [label, ids] of [[family.contribution || 'Partners',partners],['Children',children]]) {
      if (!ids.length) continue;
      const list = htmlElement('ul');
      for (const id of ids) {
        const parents = family.parentSets?.[id];
        const suffix = parents ? ' (' + uiNames(parents.map(parent => names.get(parent))) + ')' : '';
        list.append(htmlElement('li',names.get(id) + suffix));
        unlinked.delete(id);
      }
      body.append(htmlElement('h3',ui(label)),list);
    }
    const group = addDetails(family,title,body,family.id);
    if (partners.length) group.dataset.partners = partners.join(' ');
    groups.append(group);
  }
  if (unlinked.size) {
    const list = htmlElement('ul');
    for (const id of unlinked) list.append(htmlElement('li',names.get(id)));
    groups.append(htmlElement('h3',ui('Other people')),list);
  }
  const nav = document.querySelector('.collection-nav');
  nav.replaceChildren();
  for (const [index, collection] of tree.collections.entries()) {
    const section = htmlElement('section','','collection');
    section.id = 'collection-' + index;
    section.tabIndex = -1;
    if (collection.place) section.dataset.place = collection.place;
    const grid = htmlElement('div','','collection-grid');
    for (const item of collection.media) grid.append(photoFigure(item));
    section.append(htmlElement('h2',collection.title));
    addNotes(section,collection.notes || []);
    section.append(grid,localLink(ui('Back to tree'),'tree','back-to-tree'));
    document.getElementById('collections').append(section);
    nav.append(localLink(collection.title,section.id,'collection-jump'));
    nav.hidden = false;
  }
  for (const id of expanded) document.getElementById(id).open = true;
}

// Keep the whole relationship, including any distinguishing path, on one line.
function kinshipCardLabels(labels, context, showAll, font) {
  if (!labels?.length) return [];
  context.font = '13px ' + (font || 'Inter, sans-serif');
  const more = showAll ? 0 : labels[0].more ?? labels.length - 1;
  const visible = showAll ? labels : labels.slice(0, 1);
  const counts = new Map();
  for (const {term} of visible) counts.set(term, (counts.get(term) || 0) + 1);
  return visible.map(({term, description}) => {
    // Two paths can have the same term but different shared ancestors.
    const text = counts.get(term) > 1 ? description || term : term;
    const width = context.measureText(text).width + (more ? 8 + context.measureText('+' + more).width : 0);
    return {style:'kinship-label', text, more, width:Math.ceil(width), height:more ? 24 : 18};
  });
}

function kinshipCardRow(label, name, width, y) {
  const term = treeSvgElement('text', {class:'kinship-label', y:y + label.height/2 + 2,
    'text-anchor':'middle'}, label.text);
  if (!label.more) return term;
  const action = treeSvgElement('g', {class:'kinship-button', role:'button', tabindex:0,
    'aria-haspopup':'dialog', 'aria-label':name + ' – ' + label.text + ' – '
      + uiMessage('All relationships ({0})', label.more + 1)});
  term.append(treeSvgElement('tspan', {class:'kinship-more', dx:6}, '+' + label.more));
  action.append(treeSvgElement('rect', {class:'kinship-hit', x:6-width/2, y:y-2,
    width:width-12, height:label.height, rx:4}), term);
  return action;
}

function pedigreeCard(person, context, font) {
  context.font = '17px ' + (font || 'Georgia, serif');
  const name = person.unnamed ? '?' : person.name;
  const shape = person.sex === 'M' ? 'square' : person.sex === 'F' ? 'circle' : 'diamond';
  const diamond = shape === 'diamond';
  const inside = name === '?' || (/^[\p{L}\d_-]*\d[\p{L}\d_-]*$/u.test(name)
    && context.measureText(name).width <= (diamond ? 28 : 34));
  const rows = treeCardLines(name,context,82,true);
  const size = diamond ? pedigreeSize/Math.SQRT2 : pedigreeSize;
  const width = Math.max(pedigreeSize,...rows.map(row => row.width+12));
  const labelHeight = inside ? 0 : rows.length*19+8;
  const node = treeSvgElement('g',{class:'person compact pedigree', id:person.id,
    role:'button', tabindex:0, 'aria-haspopup':'dialog', 'aria-label':person.name,
    'data-pedigree-width':width, 'data-label-height':labelHeight, 'data-pedigree-shape':shape});
  const symbol = treeSvgElement('rect',{x:-size/2,y:-size/2,width:size,height:size,
    rx:shape === 'circle' ? size/2 : 0});
  if (diamond) symbol.setAttribute('transform','rotate(45)');
  node.append(symbol);
  for (const [i,row] of rows.entries()) {
    node.append(treeSvgElement('text',{class:'name',y:inside ? 6 : pedigreeSize/2+19*(i+1),
      'text-anchor':'middle'},row.text));
  }
  return {node,width,height:pedigreeSize};
}

// A shield has its own slot. Attaching arms never displaces a third photograph.
function cardImages(record, portraits, arms) {
  if (!portraits && !arms) return [];
  const available = record.media.filter(item => item.url && !item.pdf && !item.downloadOnly && item.role !== 'document');
  const photos = portraits ? available.filter(item => item.role !== 'arms').slice(0,3) : [];
  const shield = arms && available.find(item => item.role === 'arms');
  if (shield) photos.push(shield);
  return photos;
}

function cardFactory(incoming, font, images) {
  const context = document.createElement('canvas').getContext('2d');
  const factFont = '12px ' + (font || 'Inter, sans-serif');
  function lines(text, name, limit) {
    context.font = name ? '15px ' + (font || 'Georgia, serif') : factFont;
    if (name) return treeCardLines(text, context, limit, true).map(row => ({...row, style:'name'}));
    return wrapTreeSvgText(text, line => context.measureText(line).width <= limit)
      .map((line, i) => ({text:line, width:Math.ceil(context.measureText(line).width),
        style:'fact' + (i ? ' continuation' : '') + (text.includes('≈') ? ' approximate' : '')}));
  }
  return function makeCard(record, view, compact = false, labels, endpoint = false, showAll = false) {
    const person = Boolean(record.name);
    if (view === 'pedigree' && person) return pedigreeCard(record,context,font);
    const detailed = view === 'detailed';
    let facts = view === 'basic' ? record.basic : view === 'dates-places' ? record.places : record.facts;
    const terms = kinshipCardLabels(labels, context, showAll, font);
    let limit = Math.max(compact ? (person ? 112 : 88) : 230, ...terms.map(row => row.width));
    // Aliases and named relationships use “label – name” in every language.
    // Reserve their width before wrapping the person's name and other facts.
    if (person && facts === record.facts) {
      context.font = factFont;
      for (const fact of facts) {
        if (fact.includes(' – ')) limit = Math.max(limit, Math.ceil(context.measureText(fact).width));
      }
    }
    const ancestors = [];
    if (record.ancestorGroups) {
      // An existing parent line must never run through an annotation.
      if (incoming.has(record.id)) {
        facts = [...facts, ...record.ancestorGroups.map(text => ui('Ancestors') + ' – ' + text)];
      } else {
        for (const text of record.ancestorGroups) {
          for (const part of text.split('\n')) ancestors.push(...lines(part, false, limit));
        }
      }
    }
    const rows = person ? lines(record.name, true, endpoint ? Math.max(limit, 230) : limit) : [];
    const factLimit = terms.length || endpoint ? Math.max(limit, ...rows.map(row => row.width)) : limit;
    rows.push(...terms);
    for (const fact of facts) rows.push(...lines(fact, false, factLimit));
    const photos = view === 'pedigree' ? [] : cardImages(record, images?.portraits ?? detailed, images?.arms ?? detailed);
    const photoHeight = photos.length ? 76 : 0;
    const info = detailed && person && hasBiography(record);
    const minimum = compact ? (person ? 82 : 32) : (person ? 152 : 70);
    const width = Math.max(minimum, ...[...ancestors, ...rows].map(row => row.width + (compact ? 16 : 26)),
      info ? (compact ? 138 : 250) : 0, photos.length * 76);
    const step = person ? 17 : 15;
    const inset = compact ? 6 : 10;
    const height = (person ? inset * 2 : 4) + rows.reduce((sum,row) => sum + (row.height || step), 0)
      + photoHeight + (info ? 25 : 0);
    const node = treeSvgElement('g',{class:person ? 'person' : 'family'});
    let y = 0, content = node;
    if (person) {
      node.id = record.id;
      node.setAttribute('aria-label', record.name);
      if (compact) node.classList.add('compact');
      content = treeSvgElement('g',{class:'card-content'});
      node.append(treeSvgElement('rect',{x:-width/2,y:-height/2,width,height,rx:9}),content);
      if (ancestors.length) {
        const gap = compact ? 22 : 30, box = 30 + ancestors.length * 16;
        node.dataset.ancestorHeight = box + gap;
        const group = treeSvgElement('g', {class:'ancestor-group', 'data-gap':gap});
        group.append(treeSvgElement('rect', {class:'ancestor-box', x:-width/2, y:0, width, height:box, rx:9}),
          treeSvgElement('line', {class:'link ancestor-link', x1:0, x2:0}),
          treeSvgElement('text', {class:'ancestor-title', y:17, 'text-anchor':'middle'}, ui('Ancestors')));
        for (const [i,row] of ancestors.entries()) {
          group.append(treeSvgElement('text', {class:row.style, y:34+i*16, 'text-anchor':'middle'}, row.text));
        }
        node.append(group);
      }
      y = -height/2 + inset - 1;
    } else if (detailed || view === 'pedigree') {
      // The marriage text and the photograph open different dialogs.
      node.append(treeSvgElement('rect',{class:'family-hit',x:-width/2,y:photoHeight,width,height:height-photoHeight+10,
        'data-family':record.id,role:'button',tabindex:0,'aria-label':ui('Family details')}));
    }
    if (photos.length) {
      const cell = (width-10)/photos.length;
      for (const [index, photo] of photos.entries()) {
        const title = photo.title || (photo.role === 'arms' ? ui('Coat of arms') : record.name || ui('Photograph'));
        const image = treeSvgElement('image',{href:photo.preview || photo.url,x:-width/2+7+index*cell,
          y,width:cell-4,height:70,'data-photo':photo.id,role:'button',tabindex:0,'aria-label':title});
        if (photo.role === 'arms') image.setAttribute('data-arms','');
        image.append(treeSvgElement('title',{},title));
        content.append(image);
      }
      y += photoHeight;
    }
    for (const row of rows) {
      content.append(row.style === 'kinship-label' ? kinshipCardRow(row, record.name, width, y)
        : treeSvgElement('text',{class:row.style, y:y+step-4, 'text-anchor':'middle'},row.text));
      y += row.height || step;
    }
    if (info) {
      const body = treeSvgElement('foreignObject',{x:10-width/2,y,width:width-20,height:25});
      const details = htmlElement('details','','card-info');
      details.append(htmlElement('summary',ui('Details'),'card-action'));
      addNotes(details,record.notes);
      const gallery = htmlElement('p','','description card-action');
      gallery.append(localLink(record.media.length ? ui('Photos and documents') : ui('Biography'),'profile-'+record.id,'gallery-link'));
      details.append(gallery);
      body.append(details);
      content.append(body);
    }
    return {node,width,height};
  };
}

function viewerModel(tree) {
  const options = [];
  const byId = new Map();
  function refreshLanguage() {
    formatGedcomFacts(tree,ui,viewerLanguage);
    renderGroups(tree);
    options.length = 0;
    for (const person of pickerPeople(tree.people)) {
      const summary = person.facts.slice(0,2).join(' – ');
      // Keep the same option objects for the active selection and comparison.
      const option = byId.get(person.id) || new Option('', person.id);
      option.nameForms = person.nameForms;
      option.searchNames = person.searchNames;
      option.textContent = person.pickerName + (summary ? ' | ' + summary : '');
      for (const key of ['name','pickerName','sex','chrY','father','mother']) if (person[key]) option.dataset[key] = person[key];
      if (person.withoutDeath) option.dataset.withoutDeath = '1';
      options.push(option);
      byId.set(person.id, option);
    }
  }
  refreshLanguage();
  const incoming = new Set(tree.families.flatMap(f => f.children));
  for (const [,child,steps] of tree.links) if (steps) incoming.add(child);
  function cards(view, compact, {visible, labelsFor, endpoints = [], showAll = false, font, images} = {}) {
    const makeCard = cardFactory(incoming,font,images);
    const result = new Map();
    for (const person of tree.people) {
      if (visible && !visible.has(person.id)) continue;
      const card = makeCard(person, view, compact, labelsFor?.(person.id), endpoints.includes(person.id), showAll);
      result.set(person.id, card.node);
    }
    return result;
  }
  function familyCards(graph, view, compact, font, images) {
    const makeCard = cardFactory(incoming,font,images);
    const result = new Map();
    for (const [index, family] of tree.families.entries()) {
      if (family.partners.length !== 2 || (graph.unions && !graph.unions.has(index))) continue;
      const card = makeCard(view === 'pedigree' ? {id:family.id,facts:[]} : family,view,compact);
      const key = family.partners.slice().sort().join(',');
      // Multiple records for the same pair share one line in the diagram.
      const previous = result.get(key);
      if (family.gaps || previous?.gaps) {
        card.gaps = {...previous?.gaps};
        for (const [id,flag] of Object.entries(family.gaps || {})) {
          if (card.gaps[id] !== '?') card.gaps[id] = flag;
        }
        // Keep a visible stretch of line for the child junction.
        card.width = Math.max(card.width, 32 + Object.values(card.gaps)
          .reduce((sum,flag) => sum + (flag === '?' ? 48 : 28),0));
      }
      result.set(key,card);
    }
    return result;
  }
  return {...tree,options,cards,refreshLanguage,familyCards};
}

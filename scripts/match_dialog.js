// Return only expressly chosen record pairs. Escape and Cancel abandon the
// import, while Skip keeps all of the automatic identifier matches.
async function reviewGedcomMatches(merge, filenames) {
  const review = gedcomMatchReview(merge);
  const get = id => document.getElementById(id);
  let matches = review.suggestions();
  if (!matches.length && !get('always-review').checked) return [];

  const dialog = get('match-panel'), list = get('match-list'), manual = get('match-manual');
  const search = get('match-search'), more = get('match-more'), status = get('match-status');
  const all = get('match-all'), none = get('match-none');
  const preview = get('match-preview'), pickers = get('match-pickers'), add = get('match-add');
  const apply = get('match-apply'), skip = get('match-skip'), automatic = get('match-automatic');
  const files = filenames.map((name,i) => filenames.indexOf(name) === filenames.lastIndexOf(name)
    ? name : name+' ('+(i+1)+')');
  const name = person => person.names[0] || ui('Unknown name');
  const birth = person => [person.date,person.place].filter(Boolean).join(', ');
  const terms = review.people.map(person => foldTreeText([files[person.file], ...person.names,
    person.ref,birth(person)].join(' ')));
  const find = (person,query) => query.every(word => terms[person.index].includes(word));
  const queryWords = input => foldTreeText(input.value.trim()).split(/\s+/);
  const key = ({a,b}) => a.index+','+b.index;
  const expanded = new Set();
  const pageSize = 30;
  let limit = pageSize;

  function profile(person, expanded) {
    const block = htmlElement('div','','match-person');
    if (!expanded) {
      block.append(htmlElement('small',files[person.file]),htmlElement('strong',name(person)));
      if (birth(person)) block.append(htmlElement('span','✳ '+birth(person)));
      return block;
    }
    block.append(htmlElement('small',files[person.file]+'  '+person.ref));
    function fact(label,value) {
      if (!value) return;
      const line = htmlElement('div');
      line.append(htmlElement('b',ui(label)+' – '),value);
      block.append(line);
    }
    fact('Also known as',person.names.slice(1).join(', '));
    fact('Death',person.death);
    for (const role of ['Parents','Partners','Children']) {
      fact(role,[...person[role]].map(name).join(', '));
    }
    return block;
  }

  function evidence(pair) {
    const line = htmlElement('div','','match-reasons');
    if (!pair.manual) line.append(htmlElement('strong',ui(pair.confidence)));
    if (pair.reasons.length) line.append(htmlElement('span',pair.reasons.map(reason => ui(reason)).join(' / ')));
    if (pair.conflict) line.append(htmlElement('b',ui('Different birth dates'),'match-warning'));
    return line;
  }

  function row(pair,checked) {
    const {a,b} = pair;
    const item = htmlElement('article'), summary = htmlElement('div','','match-columns');
    const label = htmlElement('label'), box = htmlElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.setAttribute('aria-label',uiMessage('Merge {0} and {1}',name(a)+' ('+files[a.file]+')',name(b)+' ('+files[b.file]+')'));
    label.append(box,ui('Merge'));
    summary.append(profile(a,false),profile(b,false));
    const details = htmlElement('details'), comparison = htmlElement('div','','match-columns');
    comparison.append(profile(a,true),profile(b,true));
    details.append(htmlElement('summary',ui('Details')),comparison);
    details.open = expanded.has(key(pair));
    details.ontoggle = () => details.open ? expanded.add(key(pair)) : expanded.delete(key(pair));
    const current = checked ? {...review.compare(a,b),manual:pair.manual} : pair;
    item.append(summary,label,evidence(current),details);
    box.onchange = () => {
      if (box.checked) {
        const error = review.select(pair);
        if (error) {
          box.checked = false;
          status.textContent = ui(error);
          return;
        }
      } else review.remove(pair);
      update(pair);
    };
    return item;
  }

  function filteredRows() {
    const query = queryWords(search);
    return matches.filter(({a,b}) => find(a,query) || find(b,query));
  }

  function render(focus) {
    const rows = filteredRows();
    get('match-count').textContent = countLabel(rows.length,'match');
    const selected = review.selected;
    all.disabled = rows.every(pair => selected.has(pair));
    none.disabled = !rows.some(pair => selected.has(pair));
    const fragment = document.createDocumentFragment();
    let target;
    for (const pair of rows.slice(0,limit)) {
      const item = row(pair,selected.has(pair));
      fragment.append(item);
      if (focus && pair.a === focus.a && pair.b === focus.b) target = item.querySelector('input');
    }
    list.replaceChildren(fragment);
    if (!rows.length) list.append(htmlElement('p',ui('No matches')));
    more.hidden = rows.length <= limit;
    apply.disabled = !selected.size;
    status.textContent = uiMessage('Selected pairs – {0}',selected.size);
    if (target) target.focus();
    else if (focus) search.focus();
  }

  function update(focus) {
    // Put unresolved suggestions first after a bulk action. Preserve reading
    // order on individual edits so the focused checkbox stays on its page.
    const next = [...review.suggestions(),...review.selected];
    if (focus) {
      const rank = new Map(matches.map((pair,i) => [key(pair),i]));
      if (focus.manual) rank.set(key(focus),-1);
      const order = pair => rank.get(key(pair)) ?? matches.length;
      next.sort((a,b) => order(a)-order(b));
    }
    matches = next;
    render(focus);
    if (manual.open && left) showPreview();
  }

  // Explicit pickers also cover people for whom neither file has useful
  // matching evidence. Never select the first person on the user's behalf.
  function picker(index) {
    const section = htmlElement('div');
    const file = htmlElement('select'), query = htmlElement('input'), person = htmlElement('select');
    query.type = 'search';
    query.placeholder = ui('Find a person');
    const title = ui(index ? 'Person 2' : 'Person 1');
    const label = htmlElement('label',title);
    label.append(file);
    query.setAttribute('aria-label',title+' – '+ui('Find a person'));
    person.setAttribute('aria-label',title+' – '+ui('Name'));
    files.forEach((name,i) => file.add(new Option(name,i)));
    file.selectedIndex = index;
    section.append(label,query,person);
    pickers.append(section);
    const current = () => person.value ? review.people[Number(person.value)] : null;
    const collator = new Intl.Collator(viewerLanguage);
    function fill() {
      const words = queryWords(query);
      const available = review.people.filter(p => p.file === file.selectedIndex && find(p,words))
        .sort((a,b) => collator.compare(name(a),name(b)));
      const options = document.createDocumentFragment();
      options.append(new Option(ui(available.length ? 'Choose a person' : 'No matches'),''));
      for (const p of available) {
        options.append(new Option([name(p),birth(p),p.ref].filter(Boolean).join(' – '),p.index));
      }
      person.replaceChildren(options);
    }
    file.onchange = () => { query.value = ''; fill(); showPreview(); };
    query.oninput = () => { fill(); showPreview(); };
    person.onchange = showPreview;
    fill();
    return current;
  }
  let left, right;
  manual.ontoggle = () => {
    if (!manual.open) return;
    left ??= picker(0);
    right ??= picker(1);
    showPreview();
  };
  function showPreview() {
    const a = left(), b = right();
    preview.replaceChildren();
    add.disabled = true;
    if (!a || !b) return;
    const error = review.problem(a,b);
    if (error) {
      preview.append(htmlElement('p',ui(error),'match-warning'));
      return;
    }
    const details = htmlElement('div','','match-columns');
    for (const p of [a,b]) {
      const block = profile(p,false);
      block.append(profile(p,true));
      details.append(block);
    }
    preview.append(details,evidence({...review.compare(a,b),manual:true}));
    add.disabled = false;
  }
  add.onclick = () => {
    const pair = {...review.compare(left(),right()),manual:true};
    if (review.select(pair)) return;
    manual.open = false;
    search.value = '';
    update(pair);
  };
  search.value = '';
  search.oninput = () => { limit = pageSize; render(); };
  all.onclick = () => {
    const skipped = review.selectAll(filteredRows());
    update();
    if (skipped) status.append(htmlElement('div',
      uiMessage('Ambiguous or incompatible pairs skipped – {0}',skipped),'match-warning'));
  };
  none.onclick = () => {
    review.removeAll(filteredRows());
    update();
  };
  more.onclick = () => { limit += pageSize; render(); };
  skip.onclick = () => dialog.close('skip');
  apply.onclick = () => dialog.close('apply');
  automatic.hidden = !merge.automatic.length;
  automatic.textContent = uiMessage('Already linked by ID – {0}',countLabel(merge.automatic.length,'person'));
  manual.open = !matches.length;
  render();
  dialog.returnValue = 'cancel';
  dialog.showModal();
  await new Promise(resolve => dialog.addEventListener('close',resolve,{once:true}));
  manual.ontoggle = null;
  manual.open = false;
  for (const node of [list,pickers,preview]) node.replaceChildren();
  for (const button of [add,all,none,more,skip,apply]) button.onclick = null;
  search.oninput = null;
  search.value = '';
  if (dialog.returnValue === 'apply') return review.pairs();
  return dialog.returnValue === 'skip' ? [] : null;
}

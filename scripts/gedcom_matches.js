// This review runs only on full local imports. File references distinguish
// records in the picker but never count as evidence that people are the same.
function gedcomMatchReview(merge) {
  const roles = ['Parents','Partners','Children'];
  const people = [], byKey = new Map(), selected = new Set();
  const normalized = text => searchWords(text).join(' ');
  let groups = merge.identities([]);
  for (const record of merge.records) {
    if (record.tag !== 'INDI') continue;
    const names = new Set();
    for (const name of splitPersonNames(record,groups.get(record)).visible) {
      for (const form of [name,...tagged(name,'TRAN'),...tagged(name,'_TRAN')]) {
        for (const nicknames of [false,true]) {
          const value = personName(form,nicknames).name;
          if (value) names.add(value);
        }
      }
    }
    const forms = new Set(), given = new Set(), words = new Set();
    for (const name of names) {
      const tokens = searchWords(name);
      const key = tokens.slice().sort().join(' ');
      if (!/\p{L}/u.test(key) || /^(unknown|unnamed|anonymous|name unknown|n n|[a-z]\d+)$/i.test(key)) continue;
      forms.add(key);
      if (tokens[0].length > 1) given.add(tokens[0]);
      for (const word of tokens) {
        if (word.length > 2 && !/^(the|and|der|van|von|del|las|los|[ivxlcdm]+)$/.test(word)) words.add(word);
      }
    }
    const birth = assertedEvents(record,'BIRT')[0], death = assertedEvents(record,'DEAT')[0];
    const place = valueOfTag(birth,'PLAC');
    const person = {record, index:people.length, file:record.fileIndex, ref:record.key.replace(/^@\d+:/,'@'),
      names:[...names], forms, words, given,
      date:valueOfTag(birth,'DATE'), born:recordedDate(birth), place, location:normalized(place),
      death:[valueOfTag(death,'DATE'),valueOfTag(death,'PLAC')].filter(Boolean).join(', '),
      Parents:new Set(), Partners:new Set(), Children:new Set()};
    people.push(person);
    byKey.set(record.key,person);
  }
  for (const family of merge.records) {
    if (family.tag !== 'FAM') continue;
    const members = tag => tagged(family,tag).map(node => byKey.get(node.value)).filter(Boolean);
    const adults = [...members('HUSB'),...members('WIFE')];
    for (const parent of adults) {
      for (const partner of adults) if (parent !== partner) parent.Partners.add(partner);
      for (const child of members('CHIL')) {
        if (tagged(child.record,'FAMC').some(link => link.value === family.key && disputed(link))) continue;
        parent.Children.add(child);
        child.Parents.add(parent);
      }
    }
  }

  for (const child of people) {
    for (const link of tagged(child.record,'_GENEALIB_PARENT')) {
      const parent = byKey.get(link.value);
      parent.Children.add(child);
      child.Parents.add(parent);
    }
  }
  const pairs = () => Array.from(selected,({a,b}) => [a.record,b.record]);
  const groupOf = person => groups.get(person.record);
  const overlap = (left,right) => left.some(x => right.some(y => x.fileIndex === y.fileIndex));
  const intersects = (left,right) => {
    for (const value of left) if (right.has(value)) return true;
    return false;
  };

  // A selected pair can connect branches that already share a descendant.
  // Reject any choice that would turn a person into their own ancestor.
  function ancestor(start, target) {
    const queue = new Set([start]);
    for (const group of queue) {
      for (const record of group) for (const parent of byKey.get(record.key).Parents) {
        const next = groupOf(parent);
        if (next === target) return true;
        queue.add(next);
      }
    }
    return false;
  }

  function problem(a,b) {
    const left = groupOf(a), right = groupOf(b);
    if (left === right) return 'These records are already linked.';
    if (overlap(left,right)) return 'A match can include only one person from each file.';
    if (ancestor(left,right) || ancestor(right,left)) return 'This would make someone their own ancestor.';
    return '';
  }

  // Allow one inserted, deleted or substituted letter in a given name
  // when another part of the name also agrees.
  function closeSpelling(a,b) {
    if (a.length > b.length) return closeSpelling(b,a);
    if (a.length < 3 || b.length-a.length > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + Number(a.length === b.length)) === b.slice(i+1);
  }

  // Scores order suggestions only. Missing facts supply no evidence either way.
  function compare(a,b) {
    const reasons = [];
    let score = 0;
    function evidence(text,points) {
      reasons.push(text);
      score += points;
    }
    const same = intersects(a.forms,b.forms);
    const given = intersects(a.given,b.given);
    const shared = intersects(a.words,b.words);
    const variant = !same && shared && !given &&
      [...a.given].some(x => [...b.given].some(y => closeSpelling(x,y)));
    const similar = given || variant;
    const conflict = a.born.some((part,i) => b.born[i] && b.born[i] !== part);
    const year = a.born.length && b.born.length && !conflict;
    const date = year && a.born.length === 3 && b.born.length === 3;
    const place = a.location && a.location === b.location;
    if (same) evidence('Same name',4);
    else if (similar) evidence('Similar names',2);
    if (date) evidence('Same birth date',5);
    else if (year) evidence('Same birth year',3);
    if (place) evidence('Same birthplace',2);
    for (const role of roles) {
      const left = [...a[role]], right = [...b[role]];
      if (left.some(x => right.some(y => groupOf(x) === groupOf(y)))) {
        evidence({Parents:'Linked parent',Partners:'Linked partner',Children:'Linked child'}[role],4);
      } else if (left.some(x => right.some(y => intersects(x.forms,y.forms)))) {
        evidence({Parents:'Same parent name',Partners:'Same partner name',Children:'Same child name'}[role],2);
      }
    }
    // A shared surname, relative or birthday could also describe siblings
    // or twins. Require more than a shared first name and year as well.
    const suggest = same || (!conflict && similar && (score >= 6 || (variant && year)));
    if (conflict) score = Math.min(4,score-4);
    const confidence = score >= 9 ? 'Very high' : score >= 6 ? 'High' : 'Possible';
    return {a,b,score,confidence,reasons,conflict,suggest};
  }

  // Generate candidates through shared keys. Avoid a product of two large
  // files, especially for repeated names. More specific keys still work when
  // a common key is skipped and every record remains available manually.
  function suggestions() {
    const buckets = new Map();
    for (const p of people) {
      function index(key) {
        if (!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(p);
      }
      for (const name of p.forms) index('name '+name);
      if (p.born.length === 3) index('date '+p.born.join('-'));
      for (const word of p.words) {
        if (p.born.length) index('year '+p.born[0]+' '+word);
        if (p.location) index('place '+p.location+' '+word);
      }
      for (const role of roles) for (const relative of p[role]) {
        const group = groupOf(relative);
        if (group.length > 1) index(role+' '+group[0].key);
        for (const name of relative.forms) index(role+' name '+name);
      }
    }
    const seen = new Set(), best = new Map();
    for (const bucket of buckets.values()) {
      if (bucket.length > 100) continue;
      for (let i=0; i<bucket.length; i++) for (let j=i+1; j<bucket.length; j++) {
        const a = bucket[i], b = bucket[j];
        if (a.file === b.file) continue;
        const key = a.index+','+b.index;
        if (seen.has(key)) continue;
        seen.add(key);
        const left = groupOf(a), right = groupOf(b);
        if (overlap(left,right)) continue;
        const result = compare(a,b);
        if (!result.suggest) continue;
        const groupKey = [left,right].map(group => byKey.get(group[0].key).index).sort().join(',');
        if (!best.has(groupKey) || result.score > best.get(groupKey).score) best.set(groupKey,result);
      }
    }
    return [...best.values()].sort((a,b) => b.score-a.score || a.a.index-b.a.index);
  }

  function select(pair) {
    const error = problem(pair.a,pair.b);
    if (error) return error;
    merge.join(groups,pair.a.record,pair.b.record);
    selected.add(pair);
    return '';
  }
  function selectAll(rows) {
    // Use the suggestions in this review only. A newly linked relative may
    // generate more suggestions, which the user hasn't seen yet.
    const pending = rows.filter(pair => !selected.has(pair)).sort((a,b) => b.score-a.score);
    // Each identity can claim only one person per other file. Leave equally
    // strong alternatives for manual review instead of choosing by file order.
    const best = new Map(), ambiguous = new Set();
    function claim(person,other,pair) {
      for (const record of groupOf(other)) {
        const key = groupOf(person)[0].key + ',' + record.fileIndex;
        const first = best.get(key);
        if (!first) best.set(key,pair);
        else {
          ambiguous.add(pair);
          if (first.score === pair.score) ambiguous.add(first);
        }
      }
    }
    for (const pair of pending) {
      claim(pair.a,pair.b,pair);
      claim(pair.b,pair.a,pair);
    }
    let skipped = 0;
    for (const pair of pending) {
      if (groupOf(pair.a) === groupOf(pair.b)) continue;
      if (ambiguous.has(pair) || select(pair)) skipped++;
    }
    return skipped;
  }
  function removeAll(rows) {
    for (const pair of rows) selected.delete(pair);
    groups = merge.identities(pairs());
  }
  return {people, selected, pairs, compare, problem, suggestions, select, selectAll, removeAll,
    remove:pair => removeAll([pair])};
}

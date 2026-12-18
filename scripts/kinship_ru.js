// Build Russian names from the two lengths of the path to a common ancestor.
// A spouse of a relative needs that relative's name in the genitive case.
function russianKinshipTerm(route, sex, genitive = false) {
  const {up, down, side, kind, sharedRole, half, double} = route;
  if (!up && !down) return 'тот же человек';
  const sideText = side === 'paternal' ? ' по отцовской линии' : side === 'maternal' ? ' по материнской линии' : '';
  const siblings = up === 1 && down === 1;
  const halfSide = siblings && half && sharedRole;
  const direct = !up || !down;
  const gap = Math.abs(up - down);
  const level = Math.min(up, down);
  const stems = ['', '', 'двоюродн', 'троюродн', 'четвероюродн', 'пятиюродн', 'шестиюродн',
    'семиюродн', 'восьмиюродн', 'девятиюродн', 'десятиюродн'];

  function term(female) {
    const noun = (male, maleGen, woman, womanGen) =>
      female ? (genitive ? womanGen : woman) : (genitive ? maleGen : male);
    const adjective = stem => stem + noun('ый','ого','ая','ой') + ' ';
    if (direct && gap === 1) {
      if (kind === 'step') return up ? noun('отчим','отчима','мачеха','мачехи')
        : noun('пасынок','пасынка','падчерица','падчерицы');
      if (kind === 'adoptive') return up ? noun('усыновитель','усыновителя','усыновительница','усыновительницы')
        : female ? adjective('удочерённ') + (genitive ? 'дочери' : 'дочь')
          : adjective('усыновлённ') + (genitive ? 'сына' : 'сын');
      return (kind === 'foster' ? adjective('приёмн') : '') + (up ? noun('отец','отца','мать','матери')
        : noun('сын','сына','дочь','дочери'));
    }
    const brother = noun('брат','брата','сестра','сестры');
    if (siblings) {
      if (half) return adjective(sharedRole === 'father' ? 'единокровн' : sharedRole === 'mother'
        ? 'единоутробн' : 'неполнородн') + brother;
      if (kind === 'step') return adjective('сводн') + brother;
      return brother;
    }
    // A parent's cousin is a двоюродный дядя / двоюродная тётя. Across
    // two generations a grandparent's sibling is already a двоюродный дедушка.
    const rank = direct ? 0 : level + (gap >= 2 ? 1 : 0);
    const rankName = rank <= 1 ? '' : adjective(stems[rank] || rank + '-юродн');
    const prefix = (double ? adjective('двойн') : '') + rankName;
    if (!gap) return prefix + brother;
    if (gap === 1) return prefix + (up > down ? noun('дядя','дяди','тётя','тёти')
      : noun('племянник','племянника','племянница','племянницы'));
    if (up < down && gap === 2 && level === 1) {
      return adjective('внучат') + noun('племянник','племянника','племянница','племянницы');
    }
    const great = 'пра'.repeat(gap - 2);
    if (up > down) return prefix + great + (great ? noun('дед','деда','бабушка','бабушки')
      : noun('дедушка','дедушки','бабушка','бабушки'));
    return prefix + great + noun('внук','внука','внучка','внучки');
  }

  let label;
  if (sex === 'M' || sex === 'F') label = term(sex === 'F');
  else if (direct && gap === 1 && !kind) label = up ? (genitive ? 'родителя' : 'родитель')
    : (genitive ? 'ребёнка' : 'ребёнок');
  else label = term(false) + ' или ' + term(true);
  if (kind && !(direct && gap === 1) && !(siblings && kind === 'step')) {
    label += kind === 'adoptive' ? ' (через усыновление)' : kind === 'foster' ? ' (через приёмную семью)' : ' (через отчима или мачеху)';
  }
  if (half && !siblings) label += ' (через неполнородных братьев или сестёр)';
  return label + (halfSide ? '' : sideText);
}

function russianPartnerTerm(status, sex) {
  const form = (m, f, both = m + ' или ' + f) => kinshipForm(sex, m, f, both);
  switch (status) {
    case 'married': return form('муж', 'жена');
    case 'former': return form('бывший муж', 'бывшая жена');
    case 'late': return form('покойный муж', 'покойная жена');
    case 'survivor': return form('вдовец', 'вдова');
    case 'engaged': return form('жених', 'невеста');
    default: return form('партнёр','партнёрша');
  }
}

// The same English in-law label can represent several distinct relationships.
// Use the sex of the person in the middle only when it was actually recorded.
function russianAffinity(route, sex, spouseSex, fromAnchor, status) {
  const {up, down, kind, half} = route;
  const former = status === 'former';
  const spouse = spouseSex === 'M' ? (former ? 'бывшего мужа' : 'мужа')
    : spouseSex === 'F' ? (former ? 'бывшей жены' : 'жены')
      : former ? 'бывшего мужа или бывшей жены' : 'мужа или жены';
  if (!kind && !half && (spouseSex === 'M' || spouseSex === 'F') && (sex === 'M' || sex === 'F')) {
    const husband = spouseSex === 'M', male = sex === 'M';
    let word;
    if (fromAnchor && up === 1 && !down) {
      word = husband ? (male ? 'свёкор' : 'свекровь') : (male ? 'тесть' : 'тёща');
    } else if (fromAnchor && up === 1 && down === 1) {
      word = husband ? (male ? 'деверь' : 'золовка') : (male ? 'шурин' : 'свояченица');
    } else if (!fromAnchor && down === 1 && up <= 1 && male !== husband) {
      word = male ? 'зять' : 'невестка';
    }
    if (word) return (former ? (male ? 'бывший ' : 'бывшая ') : '') + word;
  }
  if (fromAnchor) return russianKinshipTerm(route, sex) + ' ' + spouse;
  return russianPartnerTerm(former ? 'former' : 'married', sex) + ' ' + russianKinshipTerm(route, spouseSex, true);
}

function russianCoInLaw(sex, former, partnersOfSiblings, sexA, sexB) {
  const prefix = former ? (sex === 'M' ? 'бывший ' : 'бывшая ') : '';
  if (partnersOfSiblings && sexA === sexB) {
    if (sexA === 'F' && sex === 'M') return prefix + 'свояк';
    if (sexA === 'M' && sex === 'F') return prefix + 'сношенница';
  }
  const spouseOf = who => kinshipForm(who,'мужа','жены','супруга или супруги');
  const siblingOf = who => kinshipForm(who,'брата','сестры','брата или сестры');
  const relation = partnersOfSiblings
    ? [russianPartnerTerm('married', sex), siblingOf(sexB), spouseOf(sexA)]
    : [kinshipForm(sex,'брат','сестра','брат или сестра'), spouseOf(sexB), siblingOf(sexA)];
  return relation.join(' ') + (former ? ' (бывший брак)' : '');
}

function russianAssociation(role, sex) {
  const form = (m, f, both = m + ' или ' + f) => kinshipForm(sex, m, f, both);
  switch (role) {
    case 'godparent': return form('крёстный отец','крёстная мать','крёстный родитель');
    case 'godchild': return form('крестник','крестница');
    case 'guardian': return 'опекун';
    case 'ward': return form('подопечный','подопечная');
    case 'friend': return form('друг','подруга');
    case 'neighbor': return form('сосед','соседка');
  }
  const [type] = role.split(' ').slice(-1);
  const group = {triplet:'тройни',quadruplet:'четверни',quintuplet:'пятерни',sextuplet:'шестерни'}[type];
  const prefix = role.startsWith('identical ') ? 'однояйцев' : role.startsWith('fraternal ') ? 'разнояйцев' : '';
  if (type === 'twin') {
    return form((prefix ? prefix + 'ый ' : '') + 'брат-близнец', (prefix ? prefix + 'ая ' : '') + 'сестра-близнец',
      (prefix ? prefix + 'ый ' : '') + 'близнец');
  }
  const sibling = form('брат','сестра');
  return group ? sibling + ' из ' + (prefix ? prefix + 'ой ' : '') + group : sibling + ' от многоплодной беременности';
}

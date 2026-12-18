// Keep the spoken relationship independent of imported names. In a phrase
// such as "daughter of a first cousin" only the second noun needs the genitive.
function greekKinshipTerm(route, sex, graph) {
  const {up,down,kind,side,half,sharedRole,double} = route;
  if (!up && !down) return 'ίδιο πρόσωπο';
  const older = up > down, gap = Math.abs(up-down), level = Math.min(up,down);
  const sibling = level === 1 && !gap;
  const form = (m,f,both = m + ' ή ' + f) => kinshipForm(sex,m,f,both);
  const branch = side === 'paternal' ? 'από την πλευρά του πατέρα'
    : side === 'maternal' ? 'από την πλευρά της μητέρας' : '';
  if (!level && gap === 1) {
    if (kind === 'step') return older ? form('πατριός','μητριά') : form('προγονός','προγονή','προγόνι');
    if (kind === 'adoptive') return older ? form('θετός πατέρας','θετή μητέρα','θετός γονέας')
      : form('θετός γιος','θετή κόρη','θετό παιδί');
    if (kind === 'foster') return older ? form('ανάδοχος πατέρας','ανάδοχη μητέρα','ανάδοχος γονέας')
      : form('γιος σε αναδοχή','κόρη σε αναδοχή','παιδί σε αναδοχή');
  }
  if (sibling && kind === 'step') return form('αδελφός εξ αγχιστείας','αδελφή εξ αγχιστείας');
  if (sibling && half) {
    const shared = sharedRole === 'father' ? ' από τον ίδιο πατέρα' : sharedRole === 'mother' ? ' από την ίδια μητέρα' : '';
    return form('ετεροθαλής αδελφός','ετεροθαλής αδελφή','ετεροθαλές αδέλφι') + shared;
  }

  function direct(ascending, n) {
    if (n === 1) return ascending ? form('πατέρας','μητέρα','γονέας') : form('γιος','κόρη','παιδί');
    if (n === 2) return ascending ? form('παππούς','γιαγιά') : form('εγγονός','εγγονή','εγγόνι');
    if (n === 3) return ascending ? form('προπάππους','προγιαγιά') : form('δισέγγονος','δισέγγονη','δισέγγονο');
    if (n === 4) return ascending ? form('προπροπάππους','προπρογιαγιά') : form('τρισέγγονος','τρισέγγονη','τρισέγγονο');
    return (ascending ? 'πρόγονος ' : 'απόγονος ') + n + 'ης γενιάς';
  }
  function ordinal(n, ending) {
    const stem = ['','πρώτ','δεύτερ','τρίτ','τέταρτ','πέμπτ','έκτ','έβδομ','όγδο','ένατ','δέκατ'][n];
    return (stem || n) + ending;
  }
  function parallel() {
    if (level === 1) return form('αδελφός','αδελφή','αδέλφι');
    return form(ordinal(level-1,'ος') + ' ξάδελφος', ordinal(level-1,'η') + ' ξαδέλφη',
      ordinal(level-1,'ο') + ' ξαδέλφι');
  }
  // Follow the recorded intermediary only on a complete path. A GEDCOM
  // grandparent shortcut can leave out the parent at the generation gap.
  function through() {
    const path = older ? route.first : route.second;
    const via = path?.length === Math.max(up,down) ? graph?.parentRoles(path[gap])?.sex : undefined;
    const of = (m,f,both = 'του ' + m + ' ή της ' + f) => kinshipForm(via,'του ' + m,'της ' + f,both);
    if (!older) return level === 1 ? of('αδελφού','αδελφής')
      : of(ordinal(level-1,'ου')+' ξαδέλφου',ordinal(level-1,'ης')+' ξαδέλφης');
    if (gap === 1) return of('πατέρα','μητέρας','του γονέα');
    if (gap === 2) return of('παππού','γιαγιάς');
    if (gap === 3) return of('προπάππου','προγιαγιάς');
    return 'προγόνου ' + gap + 'ης γενιάς';
  }
  let label;
  if (!level) label = direct(older,gap);
  else if (!gap) label = parallel();
  else if (level === 1 && gap === 1) label = older ? form('θείος','θεία') : form('ανιψιός','ανιψιά','ανίψι');
  else label = (older ? parallel() : direct(false,gap)) + ' ' + through();
  const placement = {adoptive:'μέσω υιοθεσίας',foster:'μέσω αναδοχής',step:'μέσω πατριού ή μητριάς'}[kind];
  // A parent's cousin already names the side, e.g. "της μητέρας".
  return [label, double && '(διπλή συγγένεια)', half && '(μέσω ετεροθαλών αδελφών)',
    placement && '(' + placement + ')', !(older && gap === 1 && level > 1) && branch].filter(Boolean).join(' ');
}

function greekPartnerTerm(status, sex) {
  switch (status) {
    case 'married': return 'σύζυγος';
    case 'former': return 'πρώην σύζυγος';
    case 'late': return kinshipForm(sex,'εκλιπών σύζυγος','εκλιπούσα σύζυγος','σύζυγος που απεβίωσε');
    case 'survivor': return kinshipForm(sex,'χήρος','χήρα','σύζυγος σε χηρεία');
    case 'engaged': return kinshipForm(sex,'αρραβωνιαστικός','αρραβωνιαστικιά','αρραβωνιαστικός ή αρραβωνιαστικιά');
    default: return 'σύντροφος';
  }
}

function greekAffinity(route, sex, spouseSex, fromAnchor, status, graph) {
  const {up,down,kind,half} = route;
  const form = (m,f) => kinshipForm(sex,m,f,m+' ή '+f);
  const former = status === 'former';
  if (!kind && !half && up <= 1 && down <= 1) {
    const word = !down ? form('πεθερός','πεθερά') : !up ? form('γαμπρός','νύφη') : form('κουνιάδος','κουνιάδα');
    return (former ? 'πρώην ' : '') + word;
  }
  return greekKinshipTerm(route,sex,graph) + (former ? ' από προηγούμενο γάμο' : ' εξ αγχιστείας');
}

function greekAssociation(role, sex) {
  const form = (m,f,both = m + ' ή ' + f) => kinshipForm(sex,m,f,both);
  const roles = {
    godparent:['νονός','νονά'], godchild:['βαφτισιμιός','βαφτισιμιά','βαφτιστήρι'],
    guardian:['κηδεμόνας','κηδεμόνας','κηδεμόνας'], ward:['προστατευόμενος','προστατευόμενη','προστατευόμενο πρόσωπο'],
    friend:['φίλος','φίλη'], neighbor:['γείτονας','γειτόνισσα']
  };
  if (roles[role]) return form(...roles[role]);
  const type = role.split(' ').at(-1);
  const stem = {twin:'δίδυμ',triplet:'τρίδυμ',quadruplet:'τετράδυμ',quintuplet:'πεντάδυμ',sextuplet:'εξάδυμ'}[type];
  if (!stem) return 'αδέλφι από πολύδυμη κύηση';
  const prefix = role.startsWith('identical ') ? 'μονοζυγωτικ' : role.startsWith('fraternal ') ? 'ετεροζυγωτικ' : '';
  const adjective = prefix ? form(prefix+'ός',prefix+'ή',prefix+'ό') + ' ' : '';
  return adjective + form(stem+'ος αδελφός',stem+'η αδελφή',stem+'ο αδέλφι');
}

const greekKinship = {
  term:greekKinshipTerm, partner:greekPartnerTerm, affinity:greekAffinity, association:greekAssociation,
  coParent:sex => kinshipForm(sex,'συμπέθερος','συμπεθέρα','συμπέθερος ή συμπεθέρα'),
  coInLaw(sex, former, partnersOfSiblings, first, second) {
    let term;
    if (!partnersOfSiblings) term = kinshipForm(sex,'αδελφός','αδελφή','αδέλφι') + ' συζύγου αδελφού ή αδελφής';
    else if (first === 'F' && second === 'F' && sex === 'M') term = 'μπατζανάκης';
    else if (first === 'M' && second === 'M' && sex === 'F') term = 'συνυφάδα';
    else term = 'σύζυγος ' + kinshipForm(second,'κουνιάδου','κουνιάδας','κουνιάδου ή κουνιάδας');
    return (former ? 'πρώην ' : '') + term;
  }
};

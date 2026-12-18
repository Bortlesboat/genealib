// Each pair names the person being described. A third form, when present,
// is used when sex wasn't recorded. Keep regional vocabulary in the lexicons.
const spanishKinship = familyTerms({
  same:'misma persona',
  ancestors:[null, ['padre','madre'], ['abuelo','abuela'], ['bisabuelo','bisabuela'], ['tatarabuelo','tatarabuela']],
  descendants:[null, ['hijo','hija'], ['nieto','nieta'], ['bisnieto','bisnieta'], ['tataranieto','tataranieta'], ['chozno','chozna']],
  remote:(up, n) => (up ? 'ascendiente' : 'descendiente') + ' de ' + n + '.ª generación',
  sibling:['hermano','hermana'], half:['medio hermano','media hermana'],
  older:[null, ['tío','tía'], ['tío abuelo','tía abuela'], ['tío bisabuelo','tía bisabuela'], ['tío tatarabuelo','tía tatarabuela']],
  younger:[null, ['sobrino','sobrina'], ['sobrino nieto','sobrina nieta'], ['sobrino bisnieto','sobrina bisnieta'], ['sobrino tataranieto','sobrina tataranieta']],
  cousin:['primo','prima'], first:['hermano','hermana'],
  ordinals:[null,null,['segundo','segunda'],['tercero','tercera'],['cuarto','cuarta'],['quinto','quinta'],
    ['sexto','sexta'],['séptimo','séptima'],['octavo','octava'],['noveno','novena'],['décimo','décima']],
  ordinal:(n, f) => n + (f ? '.ª' : '.º'),
  parentCousin:['tío segundo','tía segunda'], cousinChild:['sobrino segundo','sobrina segunda'],
  father:'de padre', mother:'de madre', paternal:'por parte de padre', maternal:'por parte de madre',
  paternalAdjective:['paterno','paterna'], maternalAdjective:['materno','materna'],
  double:'por partida doble', halfBranch:'(por línea de medios hermanos)',
  stepParent:['padrastro','madrastra'], stepChild:['hijastro','hijastra'], stepSibling:['hermanastro','hermanastra'],
  stepBranch:'(por vínculo de padrastro o madrastra)', adoptive:['adoptivo','adoptiva'],
  adopted:['adoptado','adoptada'], foster:'de acogida',
  partner:'pareja', married:['esposo','esposa','cónyuge'], former:['exesposo','exesposa','excónyuge'],
  engaged:['prometido','prometida'], late:['esposo fallecido','esposa fallecida','cónyuge fallecido'],
  survivor:['viudo','viuda','cónyuge superviviente'],
  parentInLaw:['suegro','suegra'], childInLaw:['yerno','nuera'], siblingInLaw:['cuñado','cuñada'],
  coParent:['consuegro','consuegra'], coSibling:['concuñado','concuñada'],
  byMarriage:['político','política'], affinity:'por afinidad', formerAffinity:'por un matrimonio anterior',
  godparent:['padrino','madrina'], godchild:['ahijado','ahijada'], guardian:['tutor','tutora'],
  ward:['tutelado','tutelada'], friend:['amigo','amiga'], neighbor:['vecino','vecina'],
  twin:['gemelo','gemela'], triplet:['trillizo','trilliza'], quadruplet:['cuatrillizo','cuatrilliza'],
  quintuplet:['quintillizo','quintilliza'], sextuplet:['sextillizo','sextilliza'],
  identical:['idéntico','idéntica'], fraternal:['dicigótico','dicigótica'], 'fraternal twin':['mellizo','melliza'],
  'multiple-birth sibling':['hermano de parto múltiple','hermana de parto múltiple'],
  of:(word, f) => (f ? 'de la ' : 'del ') + word,
  ofEither:(m,f) => 'de un ' + m + ' o una ' + f
});

const catalanKinship = familyTerms({
  same:'mateixa persona',
  ancestors:[null, ['pare','mare'], ['avi','àvia'], ['besavi','besàvia'], ['rebesavi','rebesàvia']],
  descendants:[null, ['fill','filla'], ['net','neta'], ['besnet','besneta'], ['rebesnet','rebesneta']],
  remote:(up, n) => (up ? 'ascendent' : 'descendent') + ' de ' + n + 'a generació',
  sibling:['germà','germana'], half:['mig germà','mitja germana'],
  older:[null, ['oncle','tia'], ['besoncle','bestia'], ['rebesoncle','rebestia']],
  younger:[null, ['nebot','neboda'], ['besnebot','besneboda'], ['rebesnebot','rebesneboda']],
  cousin:['cosí','cosina'], first:['germà','germana'],
  ordinals:[null,null,['segon','segona'],['tercer','tercera'],['quart','quarta'],['cinquè','cinquena'],
    ['sisè','sisena'],['setè','setena'],['vuitè','vuitena'],['novè','novena'],['desè','desena']],
  ordinal:(n, f) => n + (f ? 'a' : 'è'),
  parentCousin:['oncle valencià','tia valenciana'], cousinChild:['nebot valencià','neboda valenciana'],
  father:'de pare', mother:'de mare', paternal:'per part de pare', maternal:'per part de mare',
  paternalAdjective:['patern','paterna'], maternalAdjective:['matern','materna'],
  double:'per partida doble', halfBranch:'(per via de germans amb un sol progenitor comú)',
  stepParent:['padrastre','madrastra'], stepChild:['fillastre','fillastra'], stepSibling:['germanastre','germanastra'],
  stepBranch:'(per via de padrastre o madrastra)', adoptive:['adoptiu','adoptiva'],
  adopted:['adoptat','adoptada'], foster:'d’acollida',
  partner:'parella', married:['marit','muller','cònjuge'], former:['exmarit','exmuller','excònjuge'],
  engaged:['promès','promesa'], late:['marit difunt','muller difunta','cònjuge difunt'],
  survivor:['vidu','vídua','cònjuge supervivent'],
  parentInLaw:['sogre','sogra'], childInLaw:['gendre','nora'], siblingInLaw:['cunyat','cunyada'],
  coParent:['consogre','consogra'], coSibling:['concunyat','concunyada'],
  byMarriage:['polític','política'], affinity:'per afinitat', formerAffinity:'per un matrimoni anterior',
  godparent:['padrí','padrina'], godchild:['fillol','fillola'], guardian:['tutor','tutora'],
  ward:['tutelat','tutelada'], friend:['amic','amiga'], neighbor:['veí','veïna'],
  twin:['bessó','bessona'], triplet:['trigemin','trigèmina'], quadruplet:['quadrigemin','quadrigèmina'],
  quintuplet:['quintigemin','quintigèmina'], sextuplet:['sextigemin','sextigèmina'],
  identical:['idèntic','idèntica'], fraternal:['dizigòtic','dizigòtica'],
  'multiple-birth sibling':['germà de part múltiple','germana de part múltiple'],
  of:(word, f) => (/^[aàeèéioòóu]/.test(word) ? 'de l’' : f ? 'de la ' : 'del ') + word,
  ofEither:(m,f) => 'd’un ' + m + ' o una ' + f
});

// Spanish and Catalan count cousin degrees alike. The direction of a
// generation gap determines whether to name a parent's cousin or a cousin's child.
function familyTerms(words) {
  function form(pair, sex) {
    if (typeof pair === 'string') return pair;
    const [m,f,neutral] = pair;
    return kinshipForm(sex, m, f, neutral || (m === f ? m : m + ' o ' + f));
  }
  function qualify(pair, adjective) {
    if (typeof adjective === 'string') return pair.map(word => word + ' ' + adjective);
    return pair.map((word,i) => word + ' ' + adjective[i]);
  }
  function line(older, n) {
    const term = (older ? words.ancestors : words.descendants)[n];
    if (term) return term;
    const name = words.remote(older, n);
    return [name,name];
  }
  function cousin(degree) {
    const ordinal = degree === 1 ? words.first : words.ordinals[degree]
      || [words.ordinal(degree,false), words.ordinal(degree,true)];
    return qualify(words.cousin, ordinal);
  }
  function through(pair, sex) {
    if (pair[0] === pair[1]) return 'de ' + pair[0];
    if (sex !== 'M' && sex !== 'F') return words.ofEither(...pair);
    return words.of(form(pair,sex), sex === 'F');
  }
  function term(route, sex, graph) {
    const {up,down,kind,half,side,sharedRole} = route;
    if (!up && !down) return words.same;
    const older = up > down, gap = Math.abs(up-down), level = Math.min(up,down);
    const sibling = level === 1 && !gap;
    let pair, via = '';
    if (kind === 'step' && level === 0 && gap === 1) return form(older ? words.stepParent : words.stepChild, sex);
    if (kind === 'step' && sibling) return form(words.stepSibling, sex);
    if (!level) pair = line(older,gap);
    else if (sibling) pair = half ? words.half : words.sibling;
    else if (level === 1 && (older ? words.older : words.younger)[gap]) {
      pair = (older ? words.older : words.younger)[gap];
    } else if (!gap) pair = cousin(level-1);
    else if (level === 2 && gap === 1) pair = older ? words.parentCousin : words.cousinChild;
    else {
      // Resolve the intermediate relative only for a complete chain. A
      // two-generation GEDCOM shortcut can omit that person's identity.
      const path = older ? route.first : route.second;
      const intermediate = path?.length === Math.max(up,down) ? graph?.parentRoles(path[gap])?.sex : null;
      const parallel = level === 1 ? words.sibling : cousin(level-1);
      pair = older ? parallel : line(false,gap);
      via = through(older ? line(true,gap) : parallel, intermediate);
    }
    if (kind === 'adoptive') pair = qualify(pair, up ? words.adoptive : words.adopted);
    if (kind === 'foster') pair = qualify(pair, words.foster);
    let branch = side && words[side];
    if (half && sibling && sharedRole) branch = words[sharedRole];
    else if (side && !via && !half && level <= 1 && gap <= 4 && (sex === 'M' || sex === 'F')) {
      pair = qualify(pair, words[side + 'Adjective']);
      branch = '';
    }
    return [form(pair,sex), via, route.double && words.double, half && !sibling && words.halfBranch,
      kind === 'step' && words.stepBranch, branch].filter(Boolean).join(' ');
  }
  function affinity(route, sex, spouseSex, fromAnchor, status, graph) {
    const {up,down,kind,half} = route;
    const former = status === 'former';
    if (!kind && !half && up <= 1 && down <= 1) {
      const pair = !down ? words.parentInLaw : !up ? words.childInLaw : words.siblingInLaw;
      return form(former ? pair.map(word => 'ex' + word) : pair, sex);
    }
    const name = term(route, sex, graph);
    const simple = !kind && !half && (!up || !down || (Math.min(up, down) === 1 && Math.max(up, down) <= 3));
    const suffix = former ? words.formerAffinity : simple && (sex === 'M' || sex === 'F')
      ? form(words.byMarriage,sex) : words.affinity;
    return name + ' ' + suffix;
  }
  function association(role, sex) {
    if (words[role]) return form(words[role],sex);
    const [type, multiple] = role.split(' ');
    return form(qualify(words[multiple],words[type]),sex);
  }
  return {
    term, affinity, association,
    partner:(status, sex) => form(words[status] || words.partner,sex),
    coParent:sex => form(words.coParent,sex),
    coInLaw:(sex, former) => form(former ? words.coSibling.map(word => 'ex' + word) : words.coSibling,sex)
  };
}

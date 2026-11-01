'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../app/js/lib/grader.js');

const copernicus = {
  term: 'Nicolaus Copernicus', aka: ['Copernicus'], category: 'person',
  keywords: [['1543'], ['heliocentric', 'sun-centered', 'sun at the center'], ['de revolutionibus'], ['epicycle', 'epicycles'], ['harmony']],
};

test('coverage matches synonyms, ignores case and accents', () => {
  const r = G.coverage('In 1543 he put the SUN AT THE CENTER (De Revolutionibus).', copernicus.keywords);
  assert.equal(r.found.length, 3);
  assert.equal(r.missing.length, 2);
  assert.ok(G.coverage('Ibn Sīnā wrote the Canon', [['ibn sina']]).ratio === 1);
});

test('short tokens and numbers need word boundaries', () => {
  assert.equal(G.coverage('in 15430 years', [['1543']]).ratio, 0);
  assert.equal(G.coverage('in 1543, years', [['1543']]).ratio, 1);
  assert.equal(G.coverage('materialism', [['tia']]).ratio, 0);
});

test('checkId recognises the course framework and length guidance', () => {
  const ans = 'Nicolaus Copernicus (1473–1543) was a Polish cleric and astronomer whose De Revolutionibus (1543) placed the sun at the center of the universe. ' +
    'By looking at the technical content of his book, we can see that he kept epicycles and crystalline spheres, so his system was surprisingly close to Ptolemy\'s. ' +
    'This is significant because it shows that scientific revolutions are gradual and that harmony, not accuracy, motivated him.';
  const r = G.checkId(ans, copernicus);
  assert.deepEqual(r.framework, { x: true, y: true, z: true });
  assert.ok(r.checks.find((c) => c.id === 'name').ok);
  assert.ok(r.checks.find((c) => c.id === 'sentences').ok);
  assert.ok(r.coverage.ratio >= 0.8);
  const weak = G.checkId('He was important because he changed science.', copernicus);
  assert.ok(!weak.framework.x && !weak.checks.find((c) => c.id === 'length').ok);
});

test('name variants include surnames for people but skip particles', () => {
  const v = G.nameVariants({ term: 'Albertus Magnus', aka: [], category: 'person' });
  assert.ok(v.includes('Magnus'));
  const v2 = G.nameVariants({ term: 'Ibn al-Haytham (Alhazen)', aka: ['Alhazen'], category: 'person' });
  assert.ok(v2.includes('Ibn al-Haytham') && v2.includes('Alhazen'));
  const v3 = G.nameVariants({ term: 'De Revolutionibus', aka: [], category: 'text' });
  assert.deepEqual(v3, ['De Revolutionibus']);
});

test('mentionedTerms finds people by surname in free recall', () => {
  const terms = [{ term: 'Johannes Kepler', category: 'person' }, { term: 'Tycho Brahe', aka: ['Tycho'], category: 'person' }, { term: 'Galileo Galilei', aka: ['Galileo'], category: 'person' }];
  const r = G.mentionedTerms('Kepler used Tycho\'s data', terms);
  assert.deepEqual(r.hits.map((t) => t.term), ['Johannes Kepler', 'Tycho Brahe']);
  assert.equal(r.misses[0].term, 'Galileo Galilei');
});

test('checkEssay counts substantial paragraphs and thesis language', () => {
  const para = 'Galileo worked within a patronage system that rewarded spectacular discoveries and courtly display, which shaped his science. ';
  const essay = `Although many see the Galileo affair as science versus religion, I argue it was about patronage and authority.\n\n${para.repeat(3)}\n\n${para.repeat(3)}\n\n${para.repeat(3)}`;
  const r = G.checkEssay(essay, [{ term: 'Galileo Galilei', aka: ['Galileo'], category: 'person' }]);
  assert.ok(r.checks.find((c) => c.id === 'thesis').ok);
  assert.equal(r.paragraphs, 4);
  assert.equal(r.terms.hits.length, 1);
});

test('name variants ignore markdown, place names, titles and work titles', () => {
  const md = G.nameVariants({ term: '*Opticks* (1704)', aka: ['*Newtonianism for Ladies*'], category: 'text' });
  assert.ok(md.includes('Opticks') && md.includes('Newtonianism for Ladies'));
  assert.ok(md.every((n) => !/[*_]/.test(n)), 'no markdown markers in variants');
  assert.ok(G.nameVariants({ term: 'Adelard of Bath', category: 'person' }).includes('Adelard'));
  assert.ok(!G.nameVariants({ term: 'Adelard of Bath', category: 'person' }).includes('Bath'));
  assert.ok(!G.nameVariants({ term: 'William of Conches', category: 'person' }).includes('William'));
  assert.ok(!G.nameVariants({ term: 'Pliny the Elder', aka: ['Natural History'], category: 'person' }).includes('Elder'));
  assert.ok(!G.nameVariants({ term: 'Pliny the Elder', aka: ['Natural History'], category: 'person' }).includes('History'));
  assert.ok(!G.nameVariants({ term: 'Ptolemy', aka: ['Ptolemaic system'], category: 'person' }).includes('system'));
  assert.ok(!G.nameVariants({ term: 'Urban VIII (Maffeo Barberini)', category: 'person' }).includes('VIII'));
  const hh = G.nameVariants({ term: 'Homer and Hesiod', category: 'person' });
  assert.ok(hh.includes('Homer') && hh.includes('Hesiod'));
});

test('checkFrame grades only what the student wrote, never the app’s own frame', () => {
  const term = { term: 'Nicolaus Copernicus', aka: ['Copernicus'], category: 'person', keywords: [['1543'], ['heliocentric', 'sun-centered']] };
  const empty = G.checkFrame({ id: '', y: '', z: '' }, term);
  assert.equal(empty.passed, 0, 'an empty frame passes nothing');
  assert.equal(empty.words, 0);
  const good = G.checkFrame({
    id: 'Copernicus was a Polish astronomer and canon who published De revolutionibus in 1543.',
    y: 'that his heliocentric system was offered as a reform of mathematical astronomy, not a new physics',
    z: 'it shows the revolution began as a conservative technical project',
  }, term);
  assert.equal(good.passed, good.checks.length);
  // The name must be in the identification itself, not just somewhere else.
  const noName = G.checkFrame({ id: 'He was a Polish astronomer who published a book in 1543.', y: 'Copernicus put the sun at the centre of a heliocentric universe', z: 'it changed how astronomy related to physics' }, term);
  assert.equal(noName.checks.find((c) => c.id === 'name').ok, false);
});

test('maskNames hides whole names and plurals without blanking parts of other words', () => {
  const dee = { term: 'John Dee', category: 'person' };
  assert.equal(G.maskNames('Indeed, John Dee lent books; Dee’s library was deep.', dee), 'Indeed, ▁▁▁▁ lent books; ▁▁▁▁’s library was deep.');
  assert.equal(G.maskNames('Copernicus removed the major epicycles.', { term: 'Epicycle', aka: [] }), 'Copernicus removed the major ▁▁▁▁.');
  assert.equal(G.maskNames('The Roman court was unstable; the Roman court fell.', { term: 'The Roman (papal) court', aka: [] }), '▁▁▁▁ was unstable; ▁▁▁▁ fell.');
  assert.equal(G.maskNames('a revolution meant a cycle', { term: '“Revolution” (changing meaning)', aka: [] }), 'a ▁▁▁▁ meant a cycle');
  assert.equal(G.maskNames('**Opticks** appeared in 1704.', { term: '*Opticks* (1704)', aka: [] }), '▁▁▁▁ appeared in 1704.');
});

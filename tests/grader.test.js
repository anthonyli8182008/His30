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

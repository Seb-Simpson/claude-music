import {describe, expect, it} from 'vitest';
import {fixtureEngine, samplePuzzle} from '../src/core/fixture';
import {realize} from '../src/core/realize';
import {currentStreak, formatTime, glyphRow, newStats, previousDay, recordDaily, shareText} from '../src/ui/share';
import {resolveMotion, resolveTheme} from '../src/ui/settings';
import {
  answerWords,
  candidatesFor,
  completeTask,
  confirm,
  describeFact,
  displayGloss,
  draftAdd,
  draftBack,
  draftRemove,
  draftSpace,
  draftWords,
  knownCount,
  newProgress,
  refuse,
  restoreProgress,
  romanise,
  sortMorphemes,
  syllablesOf,
} from '../src/ui/state';
import {parseTokens, plainText, sentenceRefs} from '../src/ui/tokens';
import {nameGlyphs} from '../src/ui/screens/title';

describe('engine prose tokens', () => {
  it('splits text, glyphs, sentence refs and glosses (including keys with colons)', () => {
    expect(parseTokens('Only [[s:0]] shows a [[m:n:bird]], and [[g:g3]] is there.')).toEqual([
      {kind: 'text', text: 'Only '},
      {kind: 'sentence', index: 0},
      {kind: 'text', text: ' shows a '},
      {kind: 'morpheme', key: 'n:bird'},
      {kind: 'text', text: ', and '},
      {kind: 'glyph', glyph: 'g3'},
      {kind: 'text', text: ' is there.'},
    ]);
  });
  it('keeps malformed sentence refs visible rather than dropping them', () => {
    expect(parseTokens('see [[s:x]]')).toEqual([{kind: 'text', text: 'see '}, {kind: 'text', text: '[[s:x]]'}]);
  });
  it('reads aloud with 1-based sentences and numbered glyphs', () => {
    const t = plainText('[[g:g3]] is in [[s:1]] and means [[m:plural]].', () => 7, (k) => (k === 'plural' ? 'plural marker' : k));
    expect(t).toBe('glyph 7 is in sentence 2 and means plural marker.');
  });
  it('lists referenced sentences once, in order', () => {
    expect(sentenceRefs('[[s:3]] [[s:1]] [[s:3]]')).toEqual([3, 1]);
  });
});

describe('progress', () => {
  const p = samplePuzzle();
  const g = p.glossary[0];
  const right = p.lang.morphemeOf[g];
  const wrong = p.candidates.find((k) => k !== right)!;

  it('counts one blot per new wrong pairing, none for repeats', () => {
    const pr = newProgress(p);
    expect(refuse(pr, g, wrong)).toBe(true);
    expect(refuse(pr, g, wrong)).toBe(false);
    expect(pr.blots).toBe(1);
    expect(candidatesFor(p, pr, g).find((c) => c.key === wrong)?.state).toBe('refused');
  });

  it('marks meanings taken by other glyphs, and records how each glyph was found', () => {
    const pr = newProgress(p);
    expect(confirm(pr, g, right, 'reason')).toBe(true);
    expect(confirm(pr, g, right, 'hint')).toBe(false);
    expect(pr.how[g]).toBe('reason');
    expect(knownCount(p, pr)).toBe(1);
    const other = p.glossary[1];
    expect(candidatesFor(p, pr, other).find((c) => c.key === right)?.state).toBe('taken');
  });

  it('restores only matching, valid saves', () => {
    const pr = newProgress(p);
    confirm(pr, g, right, 'reason');
    const roundTrip = restoreProgress(p, JSON.parse(JSON.stringify(pr)));
    expect(roundTrip.confirmed).toEqual({[g]: right});
    expect(restoreProgress(p, {...pr, id: 'other'}).confirmed).toEqual({});
    expect(restoreProgress(p, 'garbage').confirmed).toEqual({});
    // A tampered save cannot claim a wrong meaning.
    expect(restoreProgress(p, {...pr, confirmed: {[g]: wrong}}).confirmed).toEqual({});
  });

  it('solves exactly once, when every task is done', () => {
    const pr = newProgress(p);
    expect(completeTask(pr, 0)).toBe(true);
    expect(pr.solved).toBe(true);
    expect(completeTask(pr, 0)).toBe(false);
  });

  it('orders candidates nouns, verbs, adjectives, grammar', () => {
    expect(sortMorphemes(['plural', 'a:big', 'v:see', 'n:cat', 'n:bird'])).toEqual(['n:cat', 'n:bird', 'v:see', 'a:big', 'plural']);
  });

  it('glosses affixes as Leipzig abbreviations', () => {
    expect(displayGloss('plural')).toEqual({text: 'pl', grammatical: true});
    expect(displayGloss('n:bird')).toEqual({text: 'bird', grammatical: false});
  });

  it('describes grammar facts in plain words', () => {
    expect(describeFact({kind: 'order', order: 'SOV'})).toBe('Word order: subject, object, verb');
    expect(describeFact({kind: 'adjAfter', value: true})).toBe('Adjectives follow their noun');
    expect(describeFact({kind: 'affixPos', affix: 'past', pos: 'prefix'})).toBe('The past-tense marker is a prefix');
  });
});

describe('write-task drafts', () => {
  it('builds words glyph by glyph and never leaves zero words', () => {
    let d = draftAdd([[]], 'a');
    d = draftAdd(d, 'b');
    d = draftSpace(d);
    expect(draftSpace(d)).toEqual(d); // no double spaces
    d = draftAdd(d, 'c');
    expect(d).toEqual([['a', 'b'], ['c']]);
    expect(draftWords(d)).toEqual([{glyphs: ['a', 'b']}, {glyphs: ['c']}]);
    expect(draftBack(d)).toEqual([['a', 'b'], []]);
    expect(draftBack(draftBack(d))).toEqual([['a', 'b']]);
    expect(draftBack([[]])).toEqual([[]]);
    expect(draftRemove(d, 1, 0)).toEqual([['a', 'b'], []]);
    expect(draftRemove([['a'], ['b']], 0, 0)).toEqual([['b']]);
  });

  it('a draft of the realised answer passes the engine check', () => {
    const p = samplePuzzle();
    const answer = answerWords(p, 0);
    const t = p.tasks[0];
    expect(t.kind === 'write' && answer).toEqual(t.kind === 'write' ? realize(p.lang, t.meaning) : null);
    let d: string[][] = [[]];
    answer.forEach((w, i) => {
      if (i) d = draftSpace(d);
      for (const g of w.glyphs) d = draftAdd(d, g);
    });
    expect(fixtureEngine.checkTask(p, 0, draftWords(d))).toEqual({ok: true});
  });

  it('reads the answer aloud and in romanisation, affixes hyphenated to their root', () => {
    const p = samplePuzzle();
    const words = answerWords(p, 0);
    expect(syllablesOf(p, words).length).toBeGreaterThanOrEqual(words.length);
    const roman = romanise(p, words);
    expect(roman.split(' ')).toHaveLength(words.length);
    expect(roman).not.toMatch(/^-|-$|--| -|- /);
  });
});

describe('results', () => {
  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(61_900)).toBe('1:01');
    expect(formatTime(3_725_000)).toBe('1:02:05');
  });

  it('share text names the effort but never a meaning', () => {
    const p = samplePuzzle();
    const pr = newProgress(p);
    confirm(pr, p.glossary[0], p.lang.morphemeOf[p.glossary[0]], 'reason');
    confirm(pr, p.glossary[1], p.lang.morphemeOf[p.glossary[1]], 'hint');
    pr.hints = 1;
    pr.blots = 2;
    pr.elapsedMs = 252_000;
    const text = shareText(p, pr, 'daily', new Date(2026, 11, 7));
    expect(text).toBe(['Glossa, Mon 7 Dec', `${p.lang.name}, tier 4, Steady`, '●◐' + '·'.repeat(p.glossary.length - 2), '4:12, 1 hint, 2 blots'].join('\n'));
    for (const k of Object.values(p.lang.morphemeOf)) if (k.includes(':')) expect(text).not.toContain(k.split(':')[1]);
    expect(glyphRow(p, {...pr, how: {}})).toBe('·'.repeat(p.glossary.length));
  });

  it('streaks continue only from yesterday, across month ends', () => {
    expect(previousDay('2026-03-01')).toBe('2026-02-28');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
    let s = recordDaily(newStats(), '2026-12-06');
    s = recordDaily(s, '2026-12-07');
    expect(recordDaily(s, '2026-12-07')).toBe(s); // once per day
    expect(s).toMatchObject({solved: 2, streak: 2, best: 2});
    expect(recordDaily(s, '2026-12-09')).toMatchObject({streak: 1, best: 2});
    expect(currentStreak(s, '2026-12-08')).toBe(2);
    expect(currentStreak(s, '2026-12-09')).toBe(0);
  });
});

describe('settings', () => {
  it('an explicit theme wins, then the host frame, then the OS', () => {
    expect(resolveTheme('dark', 'light', false)).toBe('dark');
    expect(resolveTheme('auto', 'dark', false)).toBe('dark');
    expect(resolveTheme('auto', undefined, true)).toBe('dark');
    expect(resolveTheme('auto', 'sepia', false)).toBe('light');
    expect(resolveMotion('auto', true)).toBe('reduce');
    expect(resolveMotion('full', true)).toBe('full');
  });
});

describe('title', () => {
  it('spells the name with a fixed run of distinct root glyphs', () => {
    const p = samplePuzzle();
    const a = nameGlyphs(p);
    expect(a).toEqual(nameGlyphs(p));
    expect(new Set(a).size).toBe(a.length);
    for (const g of a) expect(p.lang.morphemeOf[g]).toContain(':');
  });
});

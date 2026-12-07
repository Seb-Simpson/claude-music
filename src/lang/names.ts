/**
 * Names. Each language has:
 *  - an ENDONYM, its name for itself in its own sounds: a stem plus a word for "speech", joined
 *    the way the grammar joins things: suffixing languages say "vethi-ka", prefixing ones say
 *    "ka-vethi" (as Swahili is Ki-swahili, Japanese Nihon-go);
 *  - an English EXONYM, always one capitalised word anglicised from the stem, like real exonyms:
 *    "Vethic", "Tamsese", "Orun", or the bare stem ("Oru") when it already reads well.
 * Names are short, easy to say in English, never a real language's name (or close to one), never
 * an English word and never offensive.
 */
import type {Rng} from '../core/rng';
import type {Grammar} from '../core/types';
import {REAL_LANGUAGES} from './blocklist';
import {distance, graphemes, isEnglish, isOffensive, isVowel, makeWord, type Phonology, plain, skeleton} from './phonology';
import {weighted} from './util';

const EXO_SUFFIXES = ['ic', 'ian', 'ese', 'an', 'i'] as const;
const stripSuffix = (s: string) => s.replace(/(ian|ese|ish|ic|an|i|n)$/, '');

/** Too close to a real language's name: equal, or sharing a stem of four or more letters. */
export function resemblesRealLanguage(name: string): boolean {
  const n = plain(name);
  const stem = stripSuffix(n);
  return REAL_LANGUAGES.some((r) => {
    if (n === r || stem === r || stem === stripSuffix(r) || n === stripSuffix(r)) return true;
    const rs = stripSuffix(r);
    return (stem.length >= 4 && rs.startsWith(stem)) || (rs.length >= 4 && stem.startsWith(rs));
  });
}

/** Anglicise a stem: drop marks, shorten long vowels, "rr" to "r", initial "ng" to "n". */
const anglicise = (stem: string) => plain(stem).replace(/([aeiou])\1/g, '$1').replace(/^ng/, 'n').replace(/rr/g, 'r');

function exonym(rng: Rng, stem: string): string {
  const s = anglicise(stem);
  const vowelFinal = /[aeiou]$/.test(s);
  const base = vowelFinal ? s.slice(0, -1) : s;
  const choice = weighted<string>(rng, [
    ['bare', vowelFinal ? 2 : 0.4],
    ['n', vowelFinal ? 1 : 0],
    ...EXO_SUFFIXES.map((x) => [x, x === 'ic' ? 3 : x === 'ian' ? 2 : 1.5] as const),
  ]);
  const word = choice === 'bare' ? s : choice === 'n' ? s + 'n' : base + choice;
  return word[0].toUpperCase() + word.slice(1);
}

/** Pleasant in English: 4-9 letters, no run of three consonant sounds, not starting with a cluster. */
function pleasant(name: string): boolean {
  const n = name.toLowerCase();
  if (n.length < 4 || n.length > 9) return false;
  if (/(.)\1/.test(n.replace(/rr|ll|nn|ss/g, ''))) return false;
  const g = graphemes(n);
  let run = 0;
  for (const x of g) {
    run = isVowel(x) ? 0 : run + 1;
    if (run >= 3) return false;
  }
  return isVowel(g[0]) || isVowel(g[1]) || /^(tr|pr|br|dr|kr|gr|fl|kl|pl|thr)/.test(n);
}

export function makeNames(rng: Rng, ph: Phonology, g: Grammar, roots: string[]): {name: string; endonym: string} {
  const rootSk = roots.map(skeleton);
  const suffixing = [g.plural, g.past, g.obj ?? 'suffix'].filter((p) => p === 'suffix').length >= 2;
  for (let attempt = 0; attempt < 400; attempt++) {
    const stem = makeWord(rng, ph, weighted(rng, [[1, 3], [2, 7]]));
    const speech = makeWord(rng, ph, 1, {shapes: ['CV']});
    if (!stem || !speech || stem === speech) continue;
    if (rootSk.some((r) => distance(r, skeleton(stem)) < 1)) continue;
    const endonym = suffixing ? `${stem}-${speech}` : `${speech}-${stem}`;
    const name = exonym(rng, stem);
    if (!pleasant(name)) continue;
    if ([name, endonym, stem].some((x) => resemblesRealLanguage(x) || isEnglish(x) || isOffensive(x))) continue;
    return {name, endonym};
  }
  throw new Error(`lang: could not name a language (profile ${ph.profile})`);
}

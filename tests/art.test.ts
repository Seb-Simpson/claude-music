import fc from 'fast-check';
import {describe, expect, it} from 'vitest';
import {english} from '../src/core/realize';
import {ADJECTIVES, ANIMATE, INTRANSITIVE, NOUNS, VERBS, type Meaning, type NP} from '../src/core/types';
import {ALL_ART, NOUN_ART, pictogramSvg, VERB_ART} from '../src/art/pictograms';
import {RING, SCENE_H, SCENE_W, sceneLayout, sceneSvg, SPEED_REACH} from '../src/art/scene';

/**
 * A small well-formedness check (no DOM needed): every tag is closed in order, attribute values
 * are quoted, and the document is a single <svg> root.
 */
function wellFormed(xml: string): string | null {
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  let last = 0;
  let roots = 0;
  for (let mt = tag.exec(xml); mt; mt = tag.exec(xml)) {
    const between = xml.slice(last, mt.index);
    if (between.includes('<') || between.includes('>')) return `stray markup before ${mt[0]}`;
    last = tag.lastIndex;
    const [, close, name, , self] = mt;
    if (close) {
      if (stack.pop() !== name) return `unbalanced </${name}>`;
    } else if (!self) {
      if (stack.length === 0) roots++;
      stack.push(name);
    } else if (stack.length === 0) roots++;
  }
  if (xml.slice(last).trim()) return 'trailing text';
  if (stack.length) return `unclosed <${stack.at(-1)}>`;
  if (roots !== 1 || !xml.startsWith('<svg')) return 'not a single <svg> root';
  return null;
}

/** Every url(#id) and href="#id" in a document points at an id defined in that document. */
function danglingRefs(xml: string): string[] {
  const ids = new Set([...xml.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]));
  const refs = [...xml.matchAll(/(?:url\(#|href="#)([^)"]+)/g)].map((x) => x[1]);
  return refs.filter((x) => !ids.has(x));
}

const np = (noun: NP['noun'], plural = false, adj?: NP['adj']): NP => ({noun, plural, adj});

const arbNP = (nouns: readonly NP['noun'][]) =>
  fc.record({noun: fc.constantFrom(...nouns), plural: fc.boolean(), adj: fc.constantFrom(undefined, ...ADJECTIVES)});
const arbMeaning: fc.Arbitrary<Meaning> = fc
  .record({subj: arbNP(ANIMATE), verb: fc.constantFrom(...VERBS), obj: arbNP(NOUNS), past: fc.boolean()})
  .map((m) => (INTRANSITIVE.includes(m.verb) ? {subj: m.subj, verb: m.verb, past: m.past} : m));

describe('test helpers', () => {
  it('the well-formedness check rejects broken markup', () => {
    expect(wellFormed('<svg><g></g><path d="M0 0"/></svg>')).toBeNull();
    expect(wellFormed('<svg><g></svg>')).not.toBeNull();
    expect(wellFormed('<svg></svg><svg></svg>')).not.toBeNull();
    expect(wellFormed('<svg><path d=M0/></svg>')).not.toBeNull();
    expect(danglingRefs('<svg><g id="a"/><use href="#a"/><g mask="url(#b)"/></svg>')).toEqual(['b']);
  });
});

describe('pictograms', () => {
  it('has art for every noun and verb', () => {
    for (const n of NOUNS) expect(NOUN_ART[n]?.body, n).toMatch(/<path /);
    for (const v of VERBS) expect(VERB_ART[v]?.body, v).toMatch(/<path /);
    expect(ALL_ART).toHaveLength(NOUNS.length + VERBS.length);
  });

  it('keeps every drawing inside its 100-unit box with sane metrics', () => {
    for (const n of NOUNS) {
      const {span, top} = NOUN_ART[n];
      expect(span[0], n).toBeGreaterThanOrEqual(0);
      expect(span[1], n).toBeLessThanOrEqual(100);
      expect(span[1] - span[0], n).toBeGreaterThan(40);
      expect(top, n).toBeGreaterThanOrEqual(0);
      expect(top, n).toBeLessThan(60);
      // Path coordinates stay in the box (allowing for arc radii written as relative moves).
      for (const d of NOUN_ART[n].body.matchAll(/d="([^"]+)"/g)) {
        const abs = [...d[1].matchAll(/[MLHVCQ]([^a-zA-Z]+)/g)].flatMap((x) =>
          x[1]
            .trim()
            .split(/[\s,]+/)
            .map(Number),
        );
        expect(Math.min(...abs), n).toBeGreaterThanOrEqual(-1);
        expect(Math.max(...abs), n).toBeLessThanOrEqual(101);
      }
    }
  });

  it('pictogramSvg returns a well-formed, themeable svg', () => {
    for (const k of ALL_ART) {
      const svg = pictogramSvg(k);
      expect(wellFormed(svg), k).toBeNull();
      expect(svg).toContain('viewBox="0 0 100 100"');
      expect(svg).toContain('fill="currentColor"');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b/i); // no hard-coded colours
    }
    const titled = pictogramSvg('cat', {title: 'cat & <dog>', size: 28});
    expect(wellFormed(titled)).toBeNull();
    expect(titled).toContain('<title>cat &amp; &lt;dog&gt;</title>');
    expect(titled).toContain('width="28"');
  });

  it('every pictogram is distinct', () => {
    const bodies = ALL_ART.map((k) => (k in NOUN_ART ? NOUN_ART[k as NP['noun']].body : VERB_ART[k as Meaning['verb']].body));
    expect(new Set(bodies).size).toBe(bodies.length);
  });
});

describe('sceneSvg', () => {
  it('draws every subject, verb and object combination as well-formed svg with resolvable references', () => {
    for (const s of ANIMATE)
      for (const verb of VERBS)
        for (const o of INTRANSITIVE.includes(verb) ? [undefined] : NOUNS) {
          const m: Meaning = {subj: np(s), verb, obj: o ? np(o) : undefined, past: false};
          const svg = sceneSvg(m);
          expect(wellFormed(svg), english(m)).toBeNull();
          expect(danglingRefs(svg), english(m)).toEqual([]);
          expect(svg).toContain(`viewBox="0 0 ${SCENE_W} ${SCENE_H}"`);
        }
  });

  it('handles any meaning: plural, adjectives, past, intransitive', () => {
    fc.assert(
      fc.property(arbMeaning, (m) => {
        const svg = sceneSvg(m, {title: true});
        expect(wellFormed(svg)).toBeNull();
        expect(danglingRefs(svg)).toEqual([]);
        expect(svg.includes('class="scene-obj"')).toBe(!!m.obj);
        expect(svg.includes('class="scene-past"')).toBe(m.past);
        // a plural group is three uses of its unit, a singular one
        const uses = (role: 's' | 'o') => (svg.match(new RegExp(`href="#gs\\d+${role}-u"`, 'g')) ?? []).length;
        expect(uses('s')).toBe(m.subj.plural ? 3 + 3 : 1); // 3 drawn + 3 in knock-out masks (1 + 2)
        if (m.obj) expect(uses('o')).toBe(m.obj.plural ? 6 : 1);
      }),
      {numRuns: 400},
    );
  });

  it('includes the English sentence as <title> only when asked', () => {
    const m: Meaning = {subj: np('bird', true, 'big'), verb: 'chase', obj: np('fish'), past: true};
    const withTitle = sceneSvg(m, {title: true});
    expect(withTitle).toContain('<title>the big birds chased the fish</title>');
    expect(withTitle).toContain('role="img"');
    const without = sceneSvg(m);
    expect(without).not.toContain('<title>');
    expect(without).toContain('aria-hidden="true"');
  });

  it('sets a pixel size when asked, keeping the aspect ratio', () => {
    const svg = sceneSvg({subj: np('cat'), verb: 'sleep', past: false}, {size: SCENE_W * 2});
    expect(svg).toContain(`width="${SCENE_W * 2}" height="${SCENE_H * 2}"`);
  });

  it('gives every scene its own ids, so many scenes can share one page', () => {
    const m: Meaning = {subj: np('cat', true), verb: 'see', obj: np('dog', true), past: false};
    const ids = (svg: string) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
    const a = ids(sceneSvg(m));
    const b = ids(sceneSvg(m));
    expect(a.length).toBeGreaterThan(0);
    expect(a.filter((x) => b.includes(x))).toEqual([]);
  });
});

describe('sceneLayout', () => {
  const groups = (nouns: readonly NP['noun'][]) =>
    nouns.flatMap((n) => [false, true].flatMap((plural) => [undefined, ...ADJECTIVES].map((adj) => np(n, plural, adj))));

  it('fits even the widest and tallest scene inside the panel, with subject, ring and object in order', () => {
    for (const s of groups(ANIMATE))
      for (const o of groups(NOUNS).filter((g) => g.plural && g.adj === 'big')) {
        const L = sceneLayout({subj: s, verb: 'see', obj: o, past: false});
        expect(L.subj.left - SPEED_REACH - 2).toBeGreaterThanOrEqual(6); // room for chase's speed lines
        expect(L.obj!.right).toBeLessThanOrEqual(SCENE_W - 4);
        expect(Math.min(L.subj.top, L.obj!.top)).toBeGreaterThanOrEqual(0);
        expect(L.subj.right).toBeLessThan(L.ringX - RING);
        expect(L.obj!.left).toBeGreaterThan(L.ringX + RING);
      }
    for (const s of groups(ANIMATE)) {
      const L = sceneLayout({subj: s, verb: 'sleep', past: false});
      expect(L.subj.left).toBeGreaterThanOrEqual(4);
      expect(L.ringX + RING).toBeLessThanOrEqual(SCENE_W - 4);
      expect(L.subj.right).toBeLessThan(L.ringX - RING);
    }
  });

  it('draws sizes on one shared scale: small < default < big, clearly apart', () => {
    const k = (adj?: NP['adj']) => sceneLayout({subj: np('dog', false, adj), verb: 'sleep', past: false}).subj.k;
    expect(k('small') / k()).toBeLessThan(0.65);
    expect(k('big') / k()).toBeGreaterThan(1.45);
    // the same phrase is the same size in any scene
    const a = sceneLayout({subj: np('cat', false, 'big'), verb: 'see', obj: np('fish'), past: false}).subj.k;
    const b = sceneLayout({subj: np('dog'), verb: 'see', obj: np('cat', false, 'big'), past: true}).obj!.k;
    expect(a).toBe(b);
  });

  it('draws plural as three copies and singular as one', () => {
    expect(sceneLayout({subj: np('bird', true), verb: 'sing', past: false}).subj.copies).toBe(3);
    expect(sceneLayout({subj: np('bird'), verb: 'sing', past: false}).subj.copies).toBe(1);
  });
});

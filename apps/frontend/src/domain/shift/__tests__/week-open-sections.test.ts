import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import { parseDayScroll } from '../week-day-scroll';
import {
  MAX_OPEN_SECTIONS,
  openSectionId,
  openSectionsStorageKey,
  parseOpenSections,
  readOpenSections,
  setSectionOpen,
  setSectionsOpen,
  withSectionOpen,
  withSectionsOpen,
} from '../week-open-sections';

const GLOBALS = ['window', 'sessionStorage'] as const;
const originalDescriptors = GLOBALS.map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);

const stubGlobal = (name: (typeof GLOBALS)[number], value: unknown) => {
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  });
};

describe('parseOpenSections', () => {
  it('returns an empty list for missing or corrupt values', () => {
    expect(parseOpenSections(null)).toEqual([]);
    expect(parseOpenSections('not json')).toEqual([]);
    expect(parseOpenSections('{"a":1}')).toEqual([]);
  });

  it('keeps only string ids', () => {
    expect(
      parseOpenSections('["a:volunteers", 3, null, "b:waitlist"]'),
    ).toEqual(['a:volunteers', 'b:waitlist']);
  });
});

describe('withSectionOpen', () => {
  it('adds and removes an id without duplicates', () => {
    const opened = withSectionOpen(['a'], 'b', true);
    expect(opened).toEqual(['a', 'b']);
    expect(withSectionOpen(opened, 'b', true)).toEqual(['a', 'b']);
    expect(withSectionOpen(opened, 'a', false)).toEqual(['b']);
  });

  it('drops the oldest ids beyond the cap', () => {
    const full = Array.from({ length: MAX_OPEN_SECTIONS }, (_, i) => `id${i}`);
    const next = withSectionOpen(full, 'new', true);
    expect(next).toHaveLength(MAX_OPEN_SECTIONS);
    expect(next[0]).toBe('id1');
    expect(next.at(-1)).toBe('new');
  });
});

describe('withSectionsOpen', () => {
  it('opens several ids at once, newest last, without duplicates', () => {
    expect(withSectionsOpen(['a', 'b'], ['b', 'c', 'c'], true)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('closes only the given ids', () => {
    expect(withSectionsOpen(['a', 'b', 'c'], ['a', 'c', 'x'], false)).toEqual([
      'b',
    ]);
  });

  it('keeps the opened batch when the cap is reached', () => {
    const old = Array.from({ length: MAX_OPEN_SECTIONS }, (_, i) => `old${i}`);
    const next = withSectionsOpen(old, ['w1', 'w2'], true);
    expect(next).toHaveLength(MAX_OPEN_SECTIONS);
    expect(next.slice(-2)).toEqual(['w1', 'w2']);
  });
});

describe('open sections storage', () => {
  afterAll(() => {
    for (const [name, descriptor] of originalDescriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
  });

  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    stubGlobal('window', {});
    stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
  });

  it('round-trips open sections per org', () => {
    const id = openSectionId('inst1', 'volunteers');
    setSectionOpen('orgA', id, true);
    expect(readOpenSections('orgA')).toEqual([id]);
    expect(store.has(openSectionsStorageKey('orgA'))).toBe(true);

    setSectionOpen('orgA', id, false);
    expect(readOpenSections('orgA')).toEqual([]);
  });

  it('opens and closes a batch with a single write', () => {
    let writes = 0;
    stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writes += 1;
        store.set(key, value);
      },
    });
    const ids = ['i1:volunteers', 'i1:waitlist', 'i2:volunteers'];
    setSectionsOpen('orgA', ids, true);
    expect(writes).toBe(1);
    expect(readOpenSections('orgA')).toEqual(ids);

    setSectionsOpen('orgA', ids, false);
    expect(writes).toBe(2);
    expect(readOpenSections('orgA')).toEqual([]);
  });

  it('skips the write for an empty batch', () => {
    setSectionsOpen('orgA', [], true);
    expect(store.size).toBe(0);
  });

  it('reads changes made to storage after a cached read', () => {
    setSectionOpen('orgA', 'a', true);
    expect(readOpenSections('orgA')).toEqual(['a']);
    store.set(openSectionsStorageKey('orgA'), JSON.stringify(['b']));
    expect(readOpenSections('orgA')).toEqual(['b']);
  });

  it('keeps orgs apart', () => {
    setSectionOpen('orgA', openSectionId('inst1', 'waitlist'), true);
    expect(readOpenSections('orgB')).toEqual([]);
  });

  it('does not throw when storage is blocked', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked });
    const originalError = console.error;
    console.error = mock(() => {});
    try {
      expect(() => setSectionOpen('orgBlocked', 'x', true)).not.toThrow();
      // Kept in memory so the section still opens.
      expect(readOpenSections('orgBlocked')).toEqual(['x']);
    } finally {
      console.error = originalError;
    }
  });

  it('reads nothing on the server', () => {
    stubGlobal('window', undefined);
    expect(readOpenSections('orgA')).toEqual([]);
  });
});

describe('parseDayScroll', () => {
  it('restores the offset only for the same week', () => {
    const raw = JSON.stringify({ view: '/shifts', week: 'w1', left: 682 });
    expect(parseDayScroll(raw, '/shifts', 'w1')).toBe(682);
    expect(parseDayScroll(raw, '/shifts', 'w2')).toBe(0);
  });

  it('keeps pages that share the calendar apart', () => {
    const raw = JSON.stringify({ view: '/events/e1', week: 'w1', left: 682 });
    expect(parseDayScroll(raw, '/shifts', 'w1')).toBe(0);
  });

  it('ignores missing or corrupt values', () => {
    expect(parseDayScroll(null, '/shifts', 'w1')).toBe(0);
    expect(parseDayScroll('nope', '/shifts', 'w1')).toBe(0);
    expect(
      parseDayScroll(
        '{"view":"/shifts","week":"w1","left":"9"}',
        '/shifts',
        'w1',
      ),
    ).toBe(0);
  });
});

import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A `<form>` without `method` defaults to GET. A native submit — before
 * hydration, after a JS failure, or when a password manager calls
 * `form.submit()` — therefore serialises every named field into the query
 * string (VOLI-1859). `onSubmit` is not a method: it only runs when React is
 * hydrated. Server-action forms (`action={...}`) are rendered as POST by React
 * and need no explicit method.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function collectTsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTsxFiles(path, out);
    } else if (entry.name.endsWith('.tsx')) {
      out.push(path);
    }
  }
  return out;
}

interface FormTag {
  tag: string;
  line: number;
}

/**
 * Returns each JSX `<form ...>` opening tag. Tracks quotes, braces and escape
 * characters so a `>` inside `onSubmit={(e) => ...}` does not end the tag.
 */
export function openingFormTags(source: string): FormTag[] {
  const tags: FormTag[] = [];
  const opening = /<form\b/g;

  for (let match = opening.exec(source); match; match = opening.exec(source)) {
    let index = match.index + '<form'.length;
    let braces = 0;
    let quote: '"' | "'" | '`' | null = null;
    let escaped = false;

    for (; index < source.length; index += 1) {
      const char = source[index];

      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (char === '\\') {
          escaped = true;
        } else if (char === quote) {
          quote = null;
        }
        continue;
      }

      if (char === '"' || char === "'" || char === '`') {
        quote = char;
      } else if (char === '{') {
        braces += 1;
      } else if (char === '}') {
        braces = Math.max(0, braces - 1);
      } else if (char === '>' && braces === 0) {
        break;
      }
    }

    const line = source.slice(0, match.index).split('\n').length;
    tags.push({ tag: source.slice(match.index, index + 1), line });
    opening.lastIndex = index + 1;
  }

  return tags;
}

describe('frontend forms', () => {
  it('every data-submitting form declares a method or a server action', () => {
    const violations: string[] = [];

    for (const file of collectTsxFiles(SRC)) {
      const source = readFileSync(file, 'utf8');
      for (const { tag, line } of openingFormTags(source)) {
        const hasMethod = /\bmethod\s*=/.test(tag);
        const hasServerAction = /\baction\s*=\s*\{/.test(tag);
        if (!hasMethod && !hasServerAction) {
          violations.push(`${relative(SRC, file)}:${line}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('does not end a form tag at a > inside an expression', () => {
    const source = [
      '<form',
      '  onSubmit={(event) => event.preventDefault()}',
      '  className="space-y-4"',
      '>',
      '</form>',
    ].join('\n');

    expect(openingFormTags(source)).toHaveLength(1);
    expect(openingFormTags(source)[0]?.tag).toContain('className');
  });
});

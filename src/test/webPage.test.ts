// What search engines read from the web version's two pages, and what shows where their links are shared. Nobody sees a
// mistake in it by looking at the page.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../i18n/languages';

const WEB = 'https://jared-woodruff.github.io/OMF-2097-Remastered/';
const PICTURE = 'docs/media/social-preview.jpg';

/** The size of a JPEG, from its frame header. */
function jpegSize(b: Buffer): [number, number] {
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  return [0, 0];
}

describe.each([['index.html', ''], ['studio.html', 'studio.html']])('%s for search engines and shared links', (file, address) => {
  const html = fs.readFileSync(file, 'utf8');
  const meta = (name: string): string => new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '';
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';

  it('has a title and a description that fit into a search result', () => {
    expect(title).toContain('One Must Fall 2097');
    expect(title.length).toBeLessThanOrEqual(60);
    expect(meta('description')).toContain('One Must Fall 2097');
    expect(meta('description').length).toBeLessThanOrEqual(160);
  });

  it('says the same where its link is shared, with the picture', () => {
    expect(meta('og:title')).toBe(title);
    expect(meta('og:description')).toBe(meta('description'));
    expect(meta('og:url')).toBe(WEB + address);
    expect(html).toContain(`<link rel="canonical" href="${WEB + address}" />`);
    expect(meta('og:image')).toBe(`${WEB}social-preview.jpg`);
    const picture = fs.readFileSync(PICTURE);
    expect(jpegSize(picture)).toEqual([Number(meta('og:image:width')), Number(meta('og:image:height'))]);
    expect(picture.length).toBeLessThan(1_000_000); // (GitHub takes no larger one as the repository's social preview)
  });
});

it('describes the game as structured data, in every language it speaks', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const game = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'null') as Record<string, unknown>;
  expect(game['@type']).toContain('VideoGame');
  expect(game.url).toBe(WEB);
  expect([...(game.inLanguage as string[])].sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
});

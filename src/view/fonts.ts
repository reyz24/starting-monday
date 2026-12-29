// Шрифты лежат в сборке. Грузим ровно те начертания, которые есть на экране.
import caveatC from '@fontsource/caveat/files/caveat-cyrillic-700-normal.woff2?url';
import caveatL from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?url';
import delaC from '@fontsource/dela-gothic-one/files/dela-gothic-one-cyrillic-400-normal.woff2?url';
import delaL from '@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2?url';
import n7C from '@fontsource/nunito/files/nunito-cyrillic-700-normal.woff2?url';
import n7L from '@fontsource/nunito/files/nunito-latin-700-normal.woff2?url';
import n8C from '@fontsource/nunito/files/nunito-cyrillic-800-normal.woff2?url';
import n8L from '@fontsource/nunito/files/nunito-latin-800-normal.woff2?url';
import n9C from '@fontsource/nunito/files/nunito-cyrillic-900-normal.woff2?url';
import n9L from '@fontsource/nunito/files/nunito-latin-900-normal.woff2?url';
import pacC from '@fontsource/pacifico/files/pacifico-cyrillic-400-normal.woff2?url';
import pacL from '@fontsource/pacifico/files/pacifico-latin-400-normal.woff2?url';
import rubC from '@fontsource/rubik/files/rubik-cyrillic-900-normal.woff2?url';
import rubL from '@fontsource/rubik/files/rubik-latin-900-normal.woff2?url';

const CYRILLIC = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116';
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+00D7';

const FACES: [family: string, weight: string, cyrillic: string, latin: string][] = [
  ['Nunito', '700', n7C, n7L], ['Nunito', '800', n8C, n8L], ['Nunito', '900', n9C, n9L],
  ['Rubik', '900', rubC, rubL], ['Caveat', '700', caveatC, caveatL],
  ['Pacifico', '400', pacC, pacL], ['Dela Gothic One', '400', delaC, delaL],
];

export async function loadFonts(): Promise<void> {
  const jobs = FACES.flatMap(([family, weight, c, l]) => [
    new FontFace(family, `url(${c})`, { weight, unicodeRange: CYRILLIC }),
    new FontFace(family, `url(${l})`, { weight, unicodeRange: LATIN }),
  ]);
  await Promise.all(jobs.map(async (f) => {
    // Без шрифта игра остается играбельной на системном.
    try { document.fonts.add(await f.load()); } catch { /* системный шрифт */ }
  }));
}

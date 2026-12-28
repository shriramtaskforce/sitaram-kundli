/** Chromium shapes Devanagari correctly; block all network access while rendering. */
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { reportHtml, type ReportInput } from './template';

let css: string | undefined;
/** Fonts come from the @fontsource packages (SIL OFL), so nothing has to be copied by hand. */
export async function fontCss(): Promise<string> {
  if (css) return css;
  const parts: string[] = [];
  for (const [family, pkg, weight] of [['Noto Sans Devanagari', 'noto-sans-devanagari', 400], ['Noto Serif Devanagari', 'noto-serif-devanagari', 700]] as const) {
    const dir = join(dirname(require.resolve(`@fontsource/${pkg}/package.json`)), 'files');
    for (const [subset, range] of [['devanagari', 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF'], ['latin', 'U+0000-024F,U+2000-206F,U+2032']]) {
      const b64 = (await readFile(join(dir, `${pkg}-${subset}-${weight}-normal.woff2`))).toString('base64');
      parts.push(`@font-face{font-family:'${family}';font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${b64}) format('woff2')}`);
    }
  }
  return (css = parts.join(''));
}

export async function renderPdf(input: ReportInput): Promise<Buffer> {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.route('**/*', route => route.request().url().startsWith('data:') ? route.continue() : route.abort());
    await page.setContent(reportHtml(input), { waitUntil: 'load' });
    return await page.pdf({ format: 'A4', printBackground: true });
  } finally {
    await browser.close();
  }
}

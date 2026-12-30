// The form as a bookmark. Browsers limit how long one can be, so it is shortened, and only the characters that need it are encoded.
import { minify } from 'terser';
export const LONGEST = 45000;
export async function bookmark(source) {
  const { code } = await minify(source, { compress: { passes: 2 }, mangle: true });
  const mark = 'javascript:' + (code + ';void 0').replace(/[%#\s]|[^\x20-\x7e]+/g, c => c === ' ' ? c : encodeURIComponent(c));
  if (mark.length > LONGEST) throw new Error(`the bookmark is too long: ${mark.length} characters`);
  return mark;
}

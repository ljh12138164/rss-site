export function looksLikeEnglish(text: string) {
  const latin = text.replace(/[^A-Za-z]+/g, '').length
  if (latin < 20) return false

  // Avoid one match per letter. Supplementary Han characters count as one code point.
  let han = 0
  for (const _character of text.replace(/\P{Script=Han}+/gu, '')) {
    han += 1
    if (han * 2 >= latin) return false
  }
  return true
}

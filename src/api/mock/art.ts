/** Simple initials-style avatar for demo accounts. */
export function logoArt(letter: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" fill="${bg}"/><circle cx="80" cy="80" r="52" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4"/><text x="80" y="101" font-size="62" font-weight="700" text-anchor="middle" fill="#fff" font-family="Georgia,serif">${letter}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

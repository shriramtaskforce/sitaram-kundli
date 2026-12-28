/** Design tokens. Primary bhagwa is #FF7900 (locked 27 December 2026). */
export const TOKENS = {
  bhagwa: '#FF7900',
  cream: '#FFF8E7',
  maroon: '#6D1B1B',
  ink: '#2B1B12',
  lagna: '#FFE4CC',
  border: '#E6C9A8',
} as const;
// Text on bhagwa must be ink (#2B1B12): white on #FF7900 fails the WCAG contrast minimum.

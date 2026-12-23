// Short forms of note names for tight spaces (keyboard keys, the pitch circle). The full name
// stays in each note's title and in screen-reader text.
export function shortNoteName(name: string): string {
  return name.replace(/ half-flat$/, '½♭').replace(/ half-sharp$/, '½♯');
}

/** Rough width of a name in SVG units at a font size: system sans-serif averages a little over half. */
export const nameWidth = (s: string, size: number, bold = false) => [...s].length * size * (bold ? 0.66 : 0.62);

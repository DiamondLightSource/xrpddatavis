// Fixed categorical slot order - a colour follows a plot for its whole life,
// it is never reassigned by position in the list. Past eight live plots the
// slots repeat, so repeats are separated by line style as well as hue.
//
// One palette for both colour schemes: on WebGL traces Plotly treats any
// trace colour change as a full recalculation, so per-scheme colours made
// every light/dark switch re-process every point of every plot. These are
// the former dark-scheme values, which pass the dataviz skill's palette
// validator against both the light and the dark surface.
export const PALETTE = [
  "#3987e5",
  "#d95926",
  "#199e70",
  "#c98500",
  "#d55181",
  "#008300",
  "#9085e9",
  "#e66767",
] as const;

export const DASHES = ["solid", "dot", "dashdot", "longdash"] as const;

export function seriesColour(colourIndex: number): string {
  return PALETTE[colourIndex % PALETTE.length];
}

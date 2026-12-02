/** Tolofy brand colour tokens. Use only these. */
export const colors = {
  hara: '#0E5A47', // Primary: logo, buttons, headers, active tab
  raat: '#093D31', // Dark grounds, large panels, dark-mode surfaces
  taamba: '#C0652F', // Value accent: amounts, highlights, key numbers
  taambaDeep: '#9A4A1E', // Copper text on light grounds (AA contrast)
  ret: '#F1E6D3', // Cards and warm panels
  cream: '#FBF7F0', // App background; text on green
  koyla: '#1E2B27', // Body text (never pure black)
  graphite: '#4A5753', // Secondary text
  sprout: '#6BBF59', // Graphics/illustration only, NEVER text
  amber: '#E3A21A', // Status: pending
  brick: '#B23A2B', // Status: dispute / error
} as const;

export type ColorToken = keyof typeof colors;

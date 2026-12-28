export interface PdfTheme {
  id: string;
  label: string;
  headerBg: [number, number, number];
  headerText: [number, number, number];
  accentColor: [number, number, number];
  watermarkColor: [number, number, number, number]; // RGBA (A = 0-255)
}

export const PDF_THEMES: PdfTheme[] = [
  {
    id: "classic_blue",
    label: "Classic Blue",
    headerBg: [20, 80, 160],
    headerText: [255, 255, 255],
    accentColor: [20, 80, 160],
    watermarkColor: [20, 80, 160, 25],
  },
  {
    id: "royal_navy",
    label: "Royal Navy",
    headerBg: [15, 32, 65],
    headerText: [255, 255, 255],
    accentColor: [15, 32, 65],
    watermarkColor: [15, 32, 65, 20],
  },
  {
    id: "emerald_green",
    label: "Emerald Green",
    headerBg: [16, 110, 60],
    headerText: [255, 255, 255],
    accentColor: [16, 110, 60],
    watermarkColor: [16, 110, 60, 22],
  },
  {
    id: "burgundy_red",
    label: "Burgundy Red",
    headerBg: [128, 20, 40],
    headerText: [255, 255, 255],
    accentColor: [128, 20, 40],
    watermarkColor: [128, 20, 40, 20],
  },
  {
    id: "charcoal_gold",
    label: "Charcoal & Gold",
    headerBg: [45, 45, 50],
    headerText: [240, 200, 100],
    accentColor: [45, 45, 50],
    watermarkColor: [45, 45, 50, 18],
  },
  {
    id: "teal_modern",
    label: "Modern Teal",
    headerBg: [0, 128, 128],
    headerText: [255, 255, 255],
    accentColor: [0, 128, 128],
    watermarkColor: [0, 128, 128, 22],
  },
];

export function getTheme(id: string): PdfTheme {
  return PDF_THEMES.find((t) => t.id === id) ?? PDF_THEMES[0];
}

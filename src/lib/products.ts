export type ProductType =
  | "rolling_shutter"
  | "polycarbonate_shutter"
  | "aluminium_window"
  | "garage_door"
  | "boom_barrier";

export interface ProductConfig {
  id: ProductType;
  label: string;
  additionalDetails: string;
  /** Whether this product uses width×height shutter calc */
  hasShutterCalc: boolean;
}

export const PRODUCT_LIST: ProductConfig[] = [
  {
    id: "rolling_shutter",
    label: "Rolling Shutter",
    hasShutterCalc: true,
    additionalDetails:
      "Shutter strip: 0.70 mm galvanized sheet\nShutter side guide: 4 inch 12 gauge\nTop cover: 0.50 mm galvanized sheet\nHeavy-duty shaft with Tata spring\nSmooth manual / motorized operation\n1 year warranty",
  },
  {
    id: "polycarbonate_shutter",
    label: "Polycarbonate Shutter",
    hasShutterCalc: false,
    additionalDetails:
      "Transparent polycarbonate sheet\nAluminium/MS frame support\nHigh security clear view design\nRust-proof structure\nPremium showroom finish\n1 year warranty",
  },
  {
    id: "aluminium_window",
    label: "Aluminium Window Shutter",
    hasShutterCalc: false,
    additionalDetails:
      "Aluminium section frame\nLightweight & durable design\nSmooth sliding/openable system\nRust-proof material\nClean finishing\n1 year warranty",
  },
  {
    id: "garage_door",
    label: "Garage Door",
    hasShutterCalc: false,
    additionalDetails:
      "Panel type door system\nHeavy-duty track & roller system\nSmooth and silent operation\nManual/motorized option\nSafety locking system\nPremium finish design\n1 year warranty",
  },
  {
    id: "boom_barrier",
    label: "Boom Barrier",
    hasShutterCalc: false,
    additionalDetails:
      "Heavy-duty boom barrier machine\nStrong aluminium arm\nFast opening & closing system\nRemote/switch control\nWeather-resistant body\n1 year warranty",
  },
];

export function getProductConfig(id: ProductType): ProductConfig {
  return PRODUCT_LIST.find((p) => p.id === id) ?? PRODUCT_LIST[0];
}

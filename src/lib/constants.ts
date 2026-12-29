import type { ProductType } from "./products";

export const COMPANY = {
  name: "BAWA ROLLING SHUTTER",
  address: "1431 Gokal Road, Trunk Bazar, Ludhiana - 141008",
  phone: "9876122235",
  email: "bawarollingshutter@gmail.com",
  gst: "03CJCPS2869G2Z2",
  pan: "CJCPS2869G",
  bank: {
    name: "Axis Bank",
    accountName: "BAWA ROLLING SHUTTER",
    accountNumber: "922020025300421",
    ifsc: "UTIB0001985",
  },
};

export const OWNER_EMAIL = "hsnandhraz@gmail.com";
export const OWNER_UID = "XExmruup2naOZYYBR1JBn5AIt413";

export const DEFAULT_UPI_ID = "hsnandhraz-2@okhdfcbank";

export const DEFAULT_SETTINGS = {
  sqFtRate: 150,
  sqmRate: 1600,
  bearingRate: 700,
  gearboxPrice: 4800,
  motorPrice: 22000,
  topCoverRate: 230,
  grillRate: 300,
  perforatedRate: 280,
  additionalDetails:
    "Shutter strip: 0.70 mm galvanized sheet\nShutter side guide: 4 inch 12 gauge\nTop cover: 0.50 mm galvanized sheet\nHeavy-duty shaft with Tata spring\n1 year warranty",
  paymentTerms:
    "30% advance with order\n50% before delivery\n20% after installation",
  defaultProduct: "rolling_shutter" as ProductType,
  upiId: DEFAULT_UPI_ID,
  pdfTheme: "classic_blue",
  billStartNo: 194,
  lastBillNo: 193,
};

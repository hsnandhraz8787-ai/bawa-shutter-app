import { describe, expect, it } from "vitest";
import { calcShutterGrossLineTotal, calcShutterLineTotal } from "@/lib/calculation";

describe("same-size shutter quantities", () => {
  it("multiplies one shutter's amount by the entered count", () => {
    expect(calcShutterLineTotal(12500, { sameSizeEnabled: true, sameSizeCount: 10 })).toBe(125000);
  });

  it("keeps a single shutter when the same-size option is off", () => {
    expect(calcShutterLineTotal(12500, { sameSizeEnabled: false, sameSizeCount: 10 })).toBe(12500);
  });

  it("rounds one shutter's complete amount before multiplying by ten", () => {
    expect(calcShutterLineTotal(13614.1, { sameSizeEnabled: true, sameSizeCount: 10 })).toBe(136140);
  });

  it("multiplies the one-shutter total including its GST", () => {
    expect(calcShutterGrossLineTotal(101.17, { id: "s1", widthFeet: 1, heightFeet: 1, inputUnit: "feet", widthComplete: true, heightComplete: true, hasGearbox: false, hasMotorShaft: false, photos: [], gstEnabled: true, sameSizeEnabled: true, sameSizeCount: 3 })).toBe(357);
  });
});
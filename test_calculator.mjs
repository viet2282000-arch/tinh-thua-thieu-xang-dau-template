import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const htmlPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

const startMarker = "/* === CALC_CORE_START === */";
const endMarker = "/* === CALC_CORE_END === */";
const startIdx = html.indexOf(startMarker);
const endIdx = html.indexOf(endMarker);
assert.ok(startIdx !== -1 && endIdx !== -1 && endIdx > startIdx, "CALC_CORE markers must exist");

const coreCode = html.slice(startIdx + startMarker.length, endIdx);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(
  `${coreCode}
  this.exported = {
    PRODUCTS,
    getProduct,
    parseFlexNumber,
    verdict,
    formatSigned,
    computeCompartment,
    computeTripSummary,
    hasLoggableTripData,
    computeLogFingerprint,
    buildLogPayload,
    normalizeDensityKgL,
    calcVCF,
    calcD15FromObserved,
    computeDensityCompartment,
    computeDensityTripSummary,
    hasLoggableDensityTripData,
    buildDensityLogPayload
  };`,
  sandbox
);

const {
  PRODUCTS,
  parseFlexNumber,
  formatSigned,
  computeCompartment,
  computeTripSummary,
  hasLoggableTripData,
  computeLogFingerprint,
  buildLogPayload,
  normalizeDensityKgL,
  calcVCF,
  calcD15FromObserved,
  computeDensityCompartment,
  computeDensityTripSummary,
  hasLoggableDensityTripData,
  buildDensityLogPayload
} = sandbox.exported;

function approxEqual(actual, expected, eps = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${expected}, got ${actual}`
  );
}

// 1. Test Excel 63 km formula parity + both DO compartments included
{
  const rows = [
    { label: "N1", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", kThermal: "0.0013", lossRate100km: "0.0006", heightSpec: "18.5", heightActual: "19.2", barem: "12.5" },
    { label: "N2", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", kThermal: "0.0013", lossRate100km: "0.0006", heightSpec: "17.0", heightActual: "17.4", barem: "12.5" },
    { label: "N3", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", kThermal: "0.0009", lossRate100km: "0.00035", heightSpec: "16.0", heightActual: "16.3", barem: "11.0" },
    { label: "N4", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", kThermal: "0.0009", lossRate100km: "0.00035", heightSpec: "15.5", heightActual: "15.5", barem: "11.0" }
  ];
  const summary = computeTripSummary(rows, { distanceKm: "63" });

  // N1: tempDiff = 31 - 29.5 = 1.5; temp = 1.5*5000*0.0013 = 9.75; loss = 5000*0.0006*63/100 = 1.89; heightDiff = 18.5-19.2 = -0.7; height = -0.7*12.5 = -8.75; net = 2.89
  approxEqual(summary.compartments[0].tempDiff, 1.5);
  approxEqual(summary.compartments[0].tempVol, 9.75);
  approxEqual(summary.compartments[0].lossVol, 1.89);
  approxEqual(summary.compartments[0].heightDiff, -0.7);
  approxEqual(summary.compartments[0].heightVol, -8.75);
  approxEqual(summary.compartments[0].netVol, 2.89);

  // N3 & N4 DO: temp = 1.5*4000*0.0009 = 5.4; loss = 4000*0.00035*63/100 = 0.882 (both N3 and N4!)
  approxEqual(summary.compartments[2].lossVol, 0.882);
  approxEqual(summary.compartments[3].lossVol, 0.882);

  // XANG total: ltt=10000, temp=19.5, loss=3.78, height=-8.75 + -5.0 = -13.75 => net = 9.53 (SURPLUS)
  approxEqual(summary.groups.XANG.ltt, 10000);
  approxEqual(summary.groups.XANG.tempVol, 19.5);
  approxEqual(summary.groups.XANG.lossVol, 3.78);
  approxEqual(summary.groups.XANG.heightVol, -13.75);
  approxEqual(summary.groups.XANG.netVol, 9.53);
  assert.equal(summary.groups.XANG.status, "SURPLUS");

  // DAU total: ltt=8000, temp=10.8, loss=1.764, height=-3.3 => net = 9.264 (SURPLUS)
  approxEqual(summary.groups.DAU.ltt, 8000);
  approxEqual(summary.groups.DAU.tempVol, 10.8);
  approxEqual(summary.groups.DAU.lossVol, 1.764);
  approxEqual(summary.groups.DAU.heightVol, -3.3);
  approxEqual(summary.groups.DAU.netVol, 9.264);
  assert.equal(summary.groups.DAU.status, "SURPLUS");
}

// 2. Test separate XANG vs DAU with multiple DO sub-products + SHORTAGE case
{
  const rows = [
    { label: "N1", productId: "E10_R95", ltt: "4000", tempActual: "30", tempInvoice: "30", heightSpec: "15", heightActual: "17", barem: "12" },
    { label: "N2", productId: "DO_005S", ltt: "5000", tempActual: "30", tempInvoice: "31", heightSpec: "15", heightActual: "14", barem: "10" },
    { label: "N3", productId: "DO_0001S", ltt: "3000", tempActual: "30", tempInvoice: "30", heightSpec: "15", heightActual: "15", barem: "10" }
  ];
  const summary = computeTripSummary(rows, { distanceKm: "50" });
  assert.equal(summary.groups.XANG.byProduct.length, 1);
  assert.equal(summary.groups.DAU.byProduct.length, 2);
  // N1 height = -24, loss = 4000*0.0006*50/100 = 1.2 => XANG net = -22.8 (SHORTAGE)
  approxEqual(summary.groups.XANG.netVol, -22.8);
  assert.equal(summary.groups.XANG.status, "SHORTAGE");
  // DAU remains SURPLUS independently
  assert.equal(summary.groups.DAU.status, "SURPLUS");
}

// 3. Test dynamic compartment counts (1, 6)
{
  const one = computeTripSummary([{ label: "N1", productId: "E10_R95", ltt: "2000" }], { distanceKm: "100" });
  assert.equal(one.groups.XANG.compartmentCount, 1);
  assert.equal(one.groups.DAU.compartmentCount, 0);

  const sixRows = Array.from({ length: 6 }, (_, i) => ({
    label: `N${i + 1}`,
    productId: i < 3 ? "E10_R95" : "DO_0001S",
    ltt: "3000"
  }));
  const six = computeTripSummary(sixRows, { distanceKm: "100" });
  assert.equal(six.compartments.length, 6);
  assert.equal(six.groups.XANG.compartmentCount, 3);
  assert.equal(six.groups.DAU.compartmentCount, 3);
  approxEqual(six.groups.XANG.ltt, 9000);
  approxEqual(six.groups.DAU.ltt, 9000);
}

// 4. Test Vietnamese comma decimals
{
  assert.equal(parseFlexNumber("30,5"), 30.5);
  assert.equal(parseFlexNumber("0,00035"), 0.00035);
  assert.equal(parseFlexNumber("6.000,5"), 6000.5);
  assert.equal(parseFlexNumber("6,000.5"), 6000.5);
  assert.equal(parseFlexNumber("  "), null);
  assert.equal(parseFlexNumber(null), null);
  assert.equal(parseFlexNumber("abc"), null);
}

// 5. Test incomplete inputs, missing km, and missing barem warnings
{
  const cIncompleteTemp = computeCompartment(
    { label: "N1", productId: "E10_R95", ltt: "5000", tempInvoice: "31", tempActual: "" },
    { distanceKm: "0" }
  );
  assert.equal(cIncompleteTemp.tempDiff, null);
  assert.equal(cIncompleteTemp.tempVol, 0);
  assert.ok(cIncompleteTemp.warnings.includes("incomplete_temp"));

  const cMissingBarem = computeCompartment(
    { label: "N2", productId: "E10_R95", ltt: "5000", heightSpec: "18", heightActual: "19", barem: "" },
    { distanceKm: "0" }
  );
  assert.equal(cMissingBarem.heightDiff, -1);
  assert.equal(cMissingBarem.heightVol, 0);
  assert.ok(cMissingBarem.warnings.includes("missing_barem"));

  const cIncompleteHeight = computeCompartment(
    { label: "N3", productId: "DO_005S", ltt: "4000", heightSpec: "15", heightActual: "", barem: "10" },
    { distanceKm: "0" }
  );
  assert.equal(cIncompleteHeight.heightDiff, null);
  assert.equal(cIncompleteHeight.heightVol, 0);
  assert.ok(cIncompleteHeight.warnings.includes("incomplete_height"));

  const cMissingKm = computeCompartment(
    { label: "N1", productId: "E10_R95", ltt: "5000" },
    { distanceKm: "" }
  );
  assert.equal(cMissingKm.lossVol, 0);
  assert.ok(cMissingKm.warnings.includes("missing_km"));
}

// 6. Test fixed ullage height formula (always Xitec - TT do, even if heightMode is ignored)
{
  const comp = computeCompartment(
    { label: "N1", productId: "E10_R95", ltt: "5000", heightSpec: "18.5", heightActual: "17.5", barem: "15" },
    { distanceKm: "0" }
  );
  approxEqual(comp.heightDiff, 1);
  approxEqual(comp.heightVol, 15);
  assert.equal(comp.status, "SURPLUS");
}

// 7. Test avoiding -0.00 near zero
{
  assert.equal(formatSigned(-0.0001), "0.00");
  assert.equal(formatSigned(0.0001), "0.00");
  assert.equal(formatSigned(-0), "0.00");
  assert.equal(formatSigned(1.234), "+1.23");
  assert.equal(formatSigned(-1.234), "-1.23");
}

// 8. Verify streamlined product list (3 items only) & UI cleanups
assert.deepEqual(Array.from(PRODUCTS, (p) => p.id), ["E10_R95", "DO_005S", "DO_0001S"]);
assert.equal(html.includes("Dầu hỏa (KO)"), false, "KO must be removed");
assert.equal(html.includes("Xăng RON 95-III"), false, "R95_III must be removed");
assert.equal(html.includes("Xăng RON 95-V"), false, "R95_V must be removed");
assert.equal(html.includes("E5 RON 92-II"), false, "E5_R92 must be removed");
assert.equal(html.includes('id="customerPreset"'), false, "customerPreset must be removed");
assert.equal(html.includes('id="customerName"'), false, "customerName must be removed");
assert.equal(html.includes('id="heightMode"'), false, "heightMode select must be removed");
assert.equal(html.includes("đo từ đáy"), false, "bottom-up dip option must be removed");
assert.ok(html.includes("Barem dung tích cổ téc"), "Barem dung tích cổ téc label must exist");

// 9. Verify 3 tables exist, 100% offline (no external URLs), and full <script> JS syntax is valid
assert.ok(html.includes('id="listTabK"'), "listTabK must exist");
assert.ok(html.includes('id="listTabDensity"'), "listTabDensity must exist");
assert.ok(html.includes('id="mobileBottomBar"'), "mobileBottomBar must exist");
assert.ok(html.includes('id="tabBtnManual"'), "tabBtnManual must exist");
assert.ok(html.includes('id="panelTabManual"'), "panelTabManual must exist");
assert.ok(html.includes("Bảng 53B"), "Bảng 53B reference must exist in Tab 3");
assert.ok(html.includes("Bảng 54B"), "Bảng 54B reference must exist in Tab 3");
assert.ok(html.includes("CL Chiều cao"), "CL Chiều cao formula must exist in Tab 3");
const externalUrls = html.match(/https?:\/\/[^\s"'<>]+/gi) || [];
const unexpectedUrls = externalUrls;
assert.ok(html.includes('const SHEET_WEBHOOK_URL = "";'), "Template SHEET_WEBHOOK_URL must be blank");
assert.deepEqual(unexpectedUrls, [], "Template HTML must contain zero external http(s) URLs");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, "<script> block must exist");
new Function(scriptMatch[1]);

// 10. Test Google Sheets logging helpers (hasLoggableTripData, computeLogFingerprint, buildLogPayload) & google_apps_script.gs syntax
{
  const emptyRows = [{ label: "N1", productId: "E10_R95", ltt: "" }];
  assert.equal(hasLoggableTripData(computeTripSummary(emptyRows, { distanceKm: "63" }), { distanceKm: "63" }), false);

  const lttOnlyRows = [{ label: "N1", productId: "E10_R95", ltt: "5000" }];
  assert.equal(hasLoggableTripData(computeTripSummary(lttOnlyRows, { distanceKm: "63" }), { distanceKm: "63" }), false);

  const fullRows = [
    { label: "N1", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", heightSpec: "18.5", heightActual: "19.2", barem: "12.5" },
    { label: "N2", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", heightSpec: "16.0", heightActual: "16.3", barem: "11.0" }
  ];
  const tripA = { distanceKm: "63", truckPlate: "88C-123.45", deliveryDate: "2026-12-15" };
  assert.equal(hasLoggableTripData(computeTripSummary(fullRows, tripA), tripA), true);

  const fp1 = computeLogFingerprint(fullRows, tripA);
  const fp2 = computeLogFingerprint(fullRows, { distanceKm: "63,0", truckPlate: " 88c-123.45 ", deliveryDate: "2026-12-15" });
  assert.equal(fp1, fp2);
  const fp3 = computeLogFingerprint(fullRows, { ...tripA, distanceKm: "64" });
  assert.notEqual(fp1, fp3);

  const payload = buildLogPayload(fullRows, tripA, "Sao chép Zalo", "Mobile");
  assert.equal(payload.source, "Sao chép Zalo");
  assert.equal(payload.deviceType, "Mobile");
  assert.equal(payload.distanceKm, 63);
  assert.equal(payload.compartmentCount, 2);
  assert.equal(payload.xangLtt, 5000);
  assert.equal(payload.xangNetVol, 2.89);
  assert.equal(payload.xangStatus, "THỪA HÀNG");
  assert.equal(payload.dauLtt, 4000);
  assert.equal(payload.dauNetVol, 2.98);
  assert.equal(payload.dauStatus, "THỪA HÀNG");
  assert.ok(payload.details.includes("N1(") && payload.details.includes("N2("));

  const gsPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "google_apps_script.gs");
  const gsCode = fs.readFileSync(gsPath, "utf8");
  new Function(gsCode);
  assert.ok(gsCode.includes("function doPost(e)"), "google_apps_script.gs must define doPost");
  assert.ok(gsCode.includes("function doGet()"), "google_apps_script.gs must define doGet");
}

// 11. Test ASTM D1250 density helpers & Tab 2 (xitec & weight modes)
{
  assert.equal(normalizeDensityKgL("0.7425"), 0.7425);
  assert.equal(normalizeDensityKgL("742.5"), 0.7425);
  assert.equal(normalizeDensityKgL("0,835"), 0.835);
  assert.equal(normalizeDensityKgL("74"), null);
  assert.equal(normalizeDensityKgL(""), null);

  approxEqual(calcVCF(0.740, 30), 0.9815, 0.0002);
  approxEqual(calcVCF(0.840, 30), 0.9873, 0.0002);

  // Round-trip hydrometer glass correction D15 -> dObs -> D15
  const dt = 30 - 15;
  const hyc = 1 - 0.000023 * dt - 2e-8 * dt * dt;
  const dObs = (0.740 * calcVCF(0.740, 30)) / hyc;
  approxEqual(calcD15FromObserved(dObs, 30, true), 0.740, 0.0001);

  // Xitec mode with separate XANG/DAU + mismatch warning on DO
  const denRows = [
    {
      label: "N1", productId: "E10_R95",
      lttInvoice: "5000", tempInvoice: "31.0", d15Invoice: "0.7400",
      tempActual: "29.5", dObsActual: "0.7271",
      heightSpec: "18.5", heightActual: "19.2", barem: "12.5"
    },
    {
      label: "N2", productId: "DO_005S",
      lttInvoice: "4000", tempInvoice: "30.5", d15Invoice: "0.8400",
      tempActual: "29.0", dObsActual: "0.8345",
      heightSpec: "16.0", heightActual: "16.3", barem: "11.0"
    }
  ];
  const xSummary = computeDensityTripSummary(denRows, { distanceKm: "63" });
  assert.equal(xSummary.groups.XANG.settledCount, 1);
  assert.equal(xSummary.groups.DAU.settledCount, 1);
  assert.equal(xSummary.groups.XANG.hasDensityMismatch, false);
  assert.equal(xSummary.groups.DAU.hasDensityMismatch, true);
  assert.ok(xSummary.compartments[1].warnings.includes("density_mismatch"));
  assert.equal(hasLoggableDensityTripData(xSummary), true);
  assert.ok(xSummary.groups.XANG.lossL15 > 0);
  assert.ok(xSummary.groups.DAU.lossL15 > 0);

  // Verify weighbridge mode has been fully removed
  assert.equal(html.includes("btnDenModeWeight"), false, "btnDenModeWeight must be removed");
  assert.equal(html.includes("Cân xe"), false, "Cân xe mode must be removed");
  assert.equal(html.includes("weightKg"), false, "weightKg must be removed");

  const denPayload = buildDensityLogPayload(denRows, { distanceKm: "63", truckPlate: "88C-123.45", deliveryDate: "2026-12-29" }, "Tỷ trọng (L15)", "Mobile");
  assert.equal(denPayload.source, "Tỷ trọng (L15)");
  assert.equal(denPayload.deviceType, "Mobile");
  assert.ok(denPayload.xangLtt > 0 && denPayload.dauLtt > 0);
  assert.ok(denPayload.details.includes("D15:") && denPayload.details.includes("VCF:"));
  assert.ok(html.includes('id="panelTabDensity"') && html.includes('id="listTabDensity"') && html.includes('id="cardDenXang"'));
}

console.log("ALL CALCULATOR TESTS PASSED");

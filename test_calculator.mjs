import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, "index.html");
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
    buildLogPayload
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
  buildLogPayload
} = sandbox.exported;

function approxEqual(actual, expected, eps = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${expected}, got ${actual}`
  );
}

// 1. Test 63 km formula parity + both DO compartments included
{
  const rows = [
    { label: "N1", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", kThermal: "0.0013", lossRate100km: "0.0006", heightSpec: "18.5", heightActual: "19.2", barem: "12.5" },
    { label: "N2", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", kThermal: "0.0013", lossRate100km: "0.0006", heightSpec: "17.0", heightActual: "17.4", barem: "12.5" },
    { label: "N3", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", kThermal: "0.0009", lossRate100km: "0.00035", heightSpec: "16.0", heightActual: "16.3", barem: "11.0" },
    { label: "N4", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", kThermal: "0.0009", lossRate100km: "0.00035", heightSpec: "15.5", heightActual: "15.5", barem: "11.0" }
  ];
  const summary = computeTripSummary(rows, { distanceKm: "63" });

  approxEqual(summary.compartments[0].tempDiff, 1.5);
  approxEqual(summary.compartments[0].tempVol, 9.75);
  approxEqual(summary.compartments[0].lossVol, 1.89);
  approxEqual(summary.compartments[0].heightDiff, -0.7);
  approxEqual(summary.compartments[0].heightVol, -8.75);
  approxEqual(summary.compartments[0].netVol, 2.89);

  approxEqual(summary.compartments[2].lossVol, 0.882);
  approxEqual(summary.compartments[3].lossVol, 0.882);

  approxEqual(summary.groups.XANG.ltt, 10000);
  approxEqual(summary.groups.XANG.netVol, 9.53);
  assert.equal(summary.groups.XANG.status, "SURPLUS");

  approxEqual(summary.groups.DAU.ltt, 8000);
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
  approxEqual(summary.groups.XANG.netVol, -22.8);
  assert.equal(summary.groups.XANG.status, "SHORTAGE");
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
  assert.ok(cIncompleteTemp.warnings.includes("incomplete_temp"));

  const cMissingBarem = computeCompartment(
    { label: "N2", productId: "E10_R95", ltt: "5000", heightSpec: "18", heightActual: "19", barem: "" },
    { distanceKm: "0" }
  );
  assert.ok(cMissingBarem.warnings.includes("missing_barem"));

  const cIncompleteHeight = computeCompartment(
    { label: "N3", productId: "DO_005S", ltt: "4000", heightSpec: "15", heightActual: "", barem: "10" },
    { distanceKm: "0" }
  );
  assert.ok(cIncompleteHeight.warnings.includes("incomplete_height"));

  const cMissingKm = computeCompartment(
    { label: "N1", productId: "E10_R95", ltt: "5000" },
    { distanceKm: "" }
  );
  assert.ok(cMissingKm.warnings.includes("missing_km"));
}

// 6. Test avoiding -0.00 near zero
{
  assert.equal(formatSigned(-0.0001), "0.00");
  assert.equal(formatSigned(0.0001), "0.00");
  assert.equal(formatSigned(-0), "0.00");
  assert.equal(formatSigned(1.234), "+1.23");
  assert.equal(formatSigned(-1.234), "-1.23");
}

// 7. Verify template is clean (blank SHEET_WEBHOOK_URL and zero http/https URLs)
assert.deepEqual(Array.from(PRODUCTS, (p) => p.id), ["E10_R95", "DO_005S", "DO_0001S"]);
assert.ok(html.includes('const SHEET_WEBHOOK_URL = "";'), "Template SHEET_WEBHOOK_URL must be blank");
assert.equal(/https?:\/\//i.test(html), false, "Template index.html must contain zero http(s) URLs");
assert.ok(html.includes("Barem dung tích cổ téc"), "Barem dung tích cổ téc label must exist");
assert.ok(html.includes('id="tableTemp"') && html.includes('id="tableLoss"') && html.includes('id="tableHeight"'));

const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, "<script> block must exist");
new Function(scriptMatch[1]);

// 8. Test logging helpers and google_apps_script.gs syntax
{
  const fullRows = [
    { label: "N1", productId: "E10_R95", ltt: "5000", tempActual: "29.5", tempInvoice: "31.0", heightSpec: "18.5", heightActual: "19.2", barem: "12.5" },
    { label: "N2", productId: "DO_005S", ltt: "4000", tempActual: "29.0", tempInvoice: "30.5", heightSpec: "16.0", heightActual: "16.3", barem: "11.0" }
  ];
  const trip = { distanceKm: "63", truckPlate: "88C-123.45", deliveryDate: "2026-12-15" };
  assert.equal(hasLoggableTripData(computeTripSummary(fullRows, trip), trip), true);
  assert.equal(
    computeLogFingerprint(fullRows, trip),
    computeLogFingerprint(fullRows, { distanceKm: "63,0", truckPlate: " 88c-123.45 ", deliveryDate: "2026-12-15" })
  );
  const payload = buildLogPayload(fullRows, trip, "Sao chép Zalo", "Mobile");
  assert.equal(payload.xangLtt, 5000);
  assert.equal(payload.dauLtt, 4000);

  const gsCode = fs.readFileSync(path.join(__dirname, "google_apps_script.gs"), "utf8");
  new Function(gsCode);
  assert.ok(gsCode.includes("function doPost(e)") && gsCode.includes("function doGet()"));
}

console.log("ALL CALCULATOR TESTS PASSED");

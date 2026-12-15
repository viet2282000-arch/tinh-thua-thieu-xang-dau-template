/*
 * HƯỚNG DẪN CÀI ĐẶT NHANH TRONG GOOGLE SHEETS:
 * 1. Mở Google Sheets mới -> Tiện ích mở rộng -> Apps Script.
 * 2. Xóa code mặc định, dán toàn bộ nội dung file này vào rồi Lưu (Ctrl+S).
 * 3. Bấm Triển khai -> Tạo bản triển khai mới -> Loại: Ứng dụng web -> Ai có quyền truy cập: Bất kỳ ai -> Sao chép URL Web App gửi lại để gắn vào phần mềm.
 */

const LOG_SHEET_NAME = "LichSuTinh";

const HEADERS = [
  "Thời gian ghi",
  "Nguồn ghi",
  "Ngày giao",
  "Biển số xe",
  "Quãng đường (km)",
  "Số ngăn",
  "Tổng LTT Xăng (L)",
  "CL Nhiệt độ Xăng (L)",
  "ĐMHH Xăng (L)",
  "CL Chiều cao Xăng (L)",
  "Thừa/Thiếu Xăng (L)",
  "Kết luận Xăng",
  "Tổng LTT Dầu (L)",
  "CL Nhiệt độ Dầu (L)",
  "ĐMHH Dầu (L)",
  "CL Chiều cao Dầu (L)",
  "Thừa/Thiếu Dầu (L)",
  "Kết luận Dầu",
  "Chi tiết các ngăn",
  "Thiết bị"
];

function safeText(val) {
  const s = String(val === null || val === undefined ? "" : val).trim();
  if (!s) return "";
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function safeNum(val) {
  const n = Number(val);
  return isFinite(n) ? n : 0;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateLogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(LOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setBackground("#004B8D")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setVerticalAlignment("middle");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet() {
  return jsonResponse({ ok: true, service: "Tinh Thua Thieu Xang Dau Logger" });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonResponse({ ok: false, error: "Server busy" });
  }
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
    if (!raw) {
      return jsonResponse({ ok: false, error: "Empty payload" });
    }
    const payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object" || !(Number(payload.compartmentCount) > 0)) {
      return jsonResponse({ ok: false, error: "Invalid payload" });
    }

    const sheet = getOrCreateLogSheet();
    const nowStr = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm:ss");

    const row = [
      nowStr,
      safeText(payload.source || "Tự động"),
      safeText(payload.deliveryDate || ""),
      safeText(payload.truckPlate || ""),
      safeNum(payload.distanceKm),
      safeNum(payload.compartmentCount),
      safeNum(payload.xangLtt),
      safeNum(payload.xangTempVol),
      safeNum(payload.xangLossVol),
      safeNum(payload.xangHeightVol),
      safeNum(payload.xangNetVol),
      safeText(payload.xangStatus || ""),
      safeNum(payload.dauLtt),
      safeNum(payload.dauTempVol),
      safeNum(payload.dauLossVol),
      safeNum(payload.dauHeightVol),
      safeNum(payload.dauNetVol),
      safeText(payload.dauStatus || ""),
      safeText(payload.details || ""),
      safeText(payload.deviceType || "")
    ];

    sheet.appendRow(row);
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

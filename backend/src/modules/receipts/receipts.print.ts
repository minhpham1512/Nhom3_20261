import type { getReceipt } from "./receipts.service.js";

type Receipt = Awaited<ReturnType<typeof getReceipt>>;

// Escape mọi dữ liệu người dùng nhập (tên người nộp, ghi chú, lý do hủy...) trước khi chèn vào HTML,
// để không ai chèn được <script> vào trang in (lỗi XSS).
const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const money = (n: number) => `${n.toLocaleString("vi-VN")} đ`;

/** Ngày giờ theo giờ Việt Nam: 06/12/2026 14:05 */
function vnDateTime(iso: string) {
  const d = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

const period = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`;

/** Trang HTML của phiếu thu, mở bằng trình duyệt rồi Ctrl+P để in. */
export function renderReceiptHtml(r: Receipt): string {
  const isCopy = r.printCount > 1;
  const cancelled = r.status === "DA_HUY";
  const rows = r.items
    .map(
      (it, i) => `
        <tr>
          <td class="c">${i + 1}</td>
          <td>${escapeHtml(it.feeName)}</td>
          <td class="c">${period(it.month)}</td>
          <td class="r">${money(it.amount)}</td>
        </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>Phiếu thu ${escapeHtml(r.receiptNumber)}</title>
<style>
  body { font-family: "Times New Roman", serif; max-width: 720px; margin: 24px auto; color: #000; position: relative; }
  h1 { text-align: center; margin: 4px 0; font-size: 24px; }
  .org { font-weight: bold; }
  .meta { text-align: center; margin-bottom: 16px; }
  .copy { text-align: center; font-weight: bold; color: #b00; border: 2px solid #b00; display: inline-block; padding: 2px 10px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th, td { border: 1px solid #000; padding: 6px 8px; }
  .c { text-align: center; } .r { text-align: right; }
  .sign { display: flex; justify-content: space-around; margin-top: 32px; text-align: center; }
  .sign div { width: 40%; min-height: 90px; }
  .void { position: absolute; top: 35%; left: 0; right: 0; text-align: center; font-size: 72px; color: rgba(200,0,0,.25);
          transform: rotate(-20deg); pointer-events: none; font-weight: bold; }
  @media print { body { margin: 0 auto; } }
</style>
</head>
<body>
  ${cancelled ? '<div class="void">ĐÃ HỦY</div>' : ""}
  <div class="org">BAN QUẢN TRỊ CHUNG CƯ BLUEMOON</div>
  <h1>PHIẾU THU</h1>
  <div class="meta">
    Số: <b>${escapeHtml(r.receiptNumber)}</b> · Ngày thu: ${vnDateTime(r.paidAt)}<br>
    ${isCopy ? `<span class="copy">BẢN SAO (lần in thứ ${r.printCount})</span>` : "<i>Bản gốc</i>"}
  </div>
  <p>Căn hộ: <b>${escapeHtml(r.apartmentCode)}</b></p>
  <p>Người nộp tiền: <b>${escapeHtml(r.payerName)}</b></p>
  <table>
    <thead><tr><th>STT</th><th>Khoản thu</th><th>Kỳ</th><th>Số tiền</th></tr></thead>
    <tbody>${rows}
      <tr><td colspan="3" class="r"><b>Tổng cộng</b></td><td class="r"><b>${money(r.totalAmount)}</b></td></tr>
    </tbody>
  </table>
  <p>Số tiền bằng chữ: <i>${escapeHtml(r.amountInWords)}</i></p>
  ${r.note ? `<p>Ghi chú: ${escapeHtml(r.note)}</p>` : ""}
  ${cancelled ? `<p><b>Phiếu đã hủy</b>${r.cancelledAt ? ` lúc ${vnDateTime(r.cancelledAt)}` : ""}. Lý do: ${escapeHtml(r.cancellationReason ?? "")}</p>` : ""}
  <div class="sign">
    <div><b>Người nộp tiền</b><br><i>(Ký, ghi rõ họ tên)</i></div>
    <div><b>Người thu tiền</b><br><i>(Ký, ghi rõ họ tên)</i><br><br><br>${escapeHtml(r.collectedByName)}</div>
  </div>
</body>
</html>`;
}

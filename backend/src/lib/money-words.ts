// Đọc số tiền thành chữ tiếng Việt cho phiếu thu (US20), ví dụ 1.250.000 → "Một triệu hai trăm năm mươi nghìn đồng".

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

/**
 * Đọc một nhóm 3 chữ số (0–999).
 * `full` = true khi nhóm này đứng sau một nhóm khác, nên phải đọc đủ "không trăm", "linh":
 * 1.005 → "một nghìn không trăm linh năm".
 */
function readGroup(n: number, full: boolean): string {
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor(n / 10) % 10;
  const units = n % 10;
  const words: string[] = [];

  if (full || hundreds > 0) words.push(`${DIGITS[hundreds]} trăm`);

  if (tens === 0) {
    if (units > 0 && (full || hundreds > 0)) words.push("linh");
  } else if (tens === 1) {
    words.push("mười");
  } else {
    words.push(`${DIGITS[tens]} mươi`);
  }

  if (units > 0) {
    if (units === 1 && tens >= 2) words.push("mốt"); // hai mươi mốt
    else if (units === 5 && tens >= 1) words.push("lăm"); // mười lăm, hai mươi lăm
    else words.push(DIGITS[units]!);
  }
  return words.join(" ");
}

const SCALES = ["", "nghìn", "triệu"];
const BILLION = 1_000_000_000n;

/** Đọc số 0 < n < 1 tỷ. `full` = true khi có phần "tỷ" đứng trước. */
function readBelowBillion(n: number, full: boolean): string {
  const groups = [Math.floor(n / 1_000_000), Math.floor(n / 1000) % 1000, n % 1000];
  const words: string[] = [];
  groups.forEach((g, i) => {
    if (g === 0) return;
    const scale = SCALES[2 - i];
    words.push(readGroup(g, full || words.length > 0) + (scale ? ` ${scale}` : ""));
  });
  return words.join(" ");
}

function readNumber(n: bigint): string {
  if (n < BILLION) return readBelowBillion(Number(n), false);
  const head = readNumber(n / BILLION);
  const rest = Number(n % BILLION);
  return rest === 0 ? `${head} tỷ` : `${head} tỷ ${readBelowBillion(rest, true)}`;
}

/** Số tiền (đồng, số nguyên không âm) bằng chữ, viết hoa chữ đầu, kết thúc bằng "đồng". */
export function amountInWords(amount: number | bigint): string {
  const n = BigInt(amount);
  if (n < 0n) throw new RangeError("Số tiền không được âm");
  const text = n === 0n ? "không" : readNumber(n);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} đồng`;
}

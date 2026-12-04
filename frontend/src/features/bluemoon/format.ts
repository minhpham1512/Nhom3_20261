export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`
}

export function formatShortTrieu(amount: number): string {
  return `${(Math.round(amount / 1e5) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '')} tr`
}

export function formatShortNumber(value: number): string {
  return value ? formatShortTrieu(value) : '0'
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

/** Accent-insensitive Vietnamese normalization (`đ` -> `d`, NFD stripped, lowercase). */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

export function niceCeiling(maxVal: number): number {
  if (maxVal <= 0) return 1
  const step = Math.pow(10, Math.floor(Math.log10(maxVal))) / 2
  return Math.ceil(maxVal / step) * step
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'BM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return parts
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

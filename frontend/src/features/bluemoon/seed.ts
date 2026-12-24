import type { Fee, Household, Member, MemberStatus, User, UserRole, UserStatus } from '@shared'

export type TowerCode = 'A' | 'B' | 'C'
export type PeriodStatusCode = 'D' | 'T' | 'C' // Đủ | Thiếu | Chưa nộp
export type PaymentMethod = 'Chuyển khoản' | 'Tiền mặt'

export interface SeedMember extends Omit<Member, 'status' | 'householdId' | 'id' | 'dateOfBirth' | 'gender' | 'identityNumber' | 'relationshipToHead' | 'isHouseholdHead' | 'fullName'> {
  id: number
  householdId: number
  fullName: string
  relationshipToHead: string
  isHouseholdHead: boolean
  dateOfBirth: string // dd/mm/yyyy for display
  gender: 'Nam' | 'Nữ' | 'Khác'
  identityNumber: string // 12-digit or '—'
  status: MemberStatus
  resCode: 'TT' | 'TR' | 'TV'
  reason?: string
  range?: string
}

export interface SeedHousehold extends Omit<Household, 'status' | 'moveInDate'> {
  id: number
  apartmentCode: string
  tower: TowerCode
  floor: number
  areaM2: number
  headOfHouseholdName: string
  headMemberId: number
  moveInDate: string // dd/mm/yyyy
  status: 'DANG_O'
  femaleHead: boolean
  members: SeedMember[]
  priorStatus: PeriodStatusCode[] // 06..10/2026
  k11Status: PeriodStatusCode
}

export interface SeedFeeItem extends Fee {
  key: string
  description: string
  isVoluntary?: boolean
  isPendingNextPeriod?: boolean
}

export interface SeedReceiptItem {
  dueKey: string
  feeName: string
  monthLabel: string // 'MM/2026'
  amount: number
}

export interface SeedReceipt {
  id: number
  receiptNumber: string
  day: number
  sortKey: number
  paidAtDisplay: string
  apartmentCode: string
  payerName: string
  method: PaymentMethod
  reason?: string
  baseCancelled?: boolean
  items: SeedReceiptItem[]
}

export interface SeedCampaign {
  id: number
  name: string
  fromDate: string
  toDate: string
  baseHouseholds: number
  baseTotal: number
  open: boolean
}

export interface SeedAccount {
  id: number
  username: string
  fullName: string
  role: UserRole
  statusCode: 'A' | 'I' | 'L'
  status: UserStatus
  lockedUntil: string | null
  lastLogin: string
  mustChangePassword: boolean
  /** Căn hộ, hộ và nhân khẩu gắn với tài khoản cư dân. */
  householdId?: number | null
  memberId?: number | null
  apartmentCode?: string | null
}

export interface SeedAuditEntry {
  id: number
  time: string
  username: string
  description: string
}

export const BILLING_MONTHS = ['06', '07', '08', '09', '10', '11'] as const
export const CURRENT_PERIOD_INDEX = 5
export const CURRENT_PERIOD_LABEL = '11/2026'
export const CURRENT_DATE_LABEL = '16/11/2026'

export const OCT_DAILY_WEIGHTS = [
  0.9, 1.6, 2.4, 1.1, 3.0, 3.8, 2.2, 4.6, 5.9, 7.7, 9.8, 11.4, 13.1, 15.6, 9.3, 5.2, 3.1, 2.6, 2.2,
  4.0, 3.3, 2.8, 1.9, 2.4, 3.6, 2.1, 1.8, 3.0, 2.5, 4.4, 4.0,
]

export interface SeedDataset {
  households: SeedHousehold[]
  mandatoryFees: { key: string; name: string; unitPrice: number }[]
  catalogFees: SeedFeeItem[]
  receipts: SeedReceipt[]
  campaigns: SeedCampaign[]
  accounts: SeedAccount[]
  initialAuditLogs: SeedAuditEntry[]
}

const SURNAMES = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi',
  'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Phan', 'Mai', 'Trịnh',
]
const MIDDLE_MALE = ['Văn', 'Đức', 'Minh', 'Quốc', 'Hữu', 'Thanh', 'Gia', 'Xuân']
const MIDDLE_FEMALE = ['Thị', 'Thu', 'Ngọc', 'Thanh', 'Minh', 'Hồng', 'Lan', 'Kim']
const GIVEN_MALE = ['Tuấn', 'Hùng', 'Bảo', 'Sơn', 'Thắng', 'Khoa', 'Huy', 'Phúc', 'Đạt', 'Nam', 'Long', 'Quang']
const GIVEN_FEMALE = ['Mai', 'Hạnh', 'Trang', 'Lan', 'Huệ', 'Hà', 'Nhung', 'Anh', 'Linh', 'Thảo', 'Hoa', 'Yến']
const AREAS = [58, 62, 65, 70, 76, 82, 88, 95]
const TV_REASONS = ['Học tập tại TP. Hồ Chí Minh', 'Công tác tại Đà Nẵng', 'Lao động tại Nhật Bản']
const NOV_DAILY_WEIGHTS = [1.2, 2.1, 0.8, 3.4, 2.6, 4.1, 1.9, 5.2, 6.8, 8.4, 10.7, 11.6, 13.4, 17.0, 11.2, 4.8]

let cachedDataset: SeedDataset | null = null

export function getSeedDataset(): SeedDataset {
  if (cachedDataset) return cachedDataset

  let seed = 20261116
  const rng = () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]
  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const makeName = (female: boolean) =>
    `${pick(SURNAMES)} ${pick(female ? MIDDLE_FEMALE : MIDDLE_MALE)} ${pick(female ? GIVEN_FEMALE : GIVEN_MALE)}`

  const households: SeedHousehold[] = []
  let householdId = 1
  let memberId = 1

  for (let floor = 2; floor <= 17; floor++) {
    for (const tower of ['A', 'B', 'C'] as const) {
      for (let unit = 1; unit <= 2; unit++) {
        const femaleHead = rng() < 0.42
        const headName = makeName(femaleHead)
        const count = [1, 2, 2, 3, 3, 3, 4, 4, 5][Math.floor(rng() * 9)]
        const surname = headName.split(' ')[0]

        interface RawMember {
          name: string
          rel: string
          dob: string
          gender: 'Nam' | 'Nữ'
          res: 'TT' | 'TR' | 'TV'
          kid?: boolean
          cccd?: string
          reason?: string
          range?: string
        }

        const rawMembers: RawMember[] = [
          {
            name: headName,
            rel: 'Chủ hộ',
            dob: `${pad2(1 + Math.floor(rng() * 28))}/${pad2(1 + Math.floor(rng() * 12))}/${1960 + Math.floor(rng() * 30)}`,
            gender: femaleHead ? 'Nữ' : 'Nam',
            res: 'TT',
          },
        ]

        for (let j = 1; j < count; j++) {
          const r = rng()
          const res: 'TT' | 'TR' | 'TV' = r < 0.07 ? 'TV' : r < 0.15 ? 'TR' : 'TT'
          if (j === 1 && res !== 'TR') {
            const spouseFemale = !femaleHead
            rawMembers.push({
              name: makeName(spouseFemale),
              rel: femaleHead ? 'Chồng' : 'Vợ',
              dob: `${pad2(1 + Math.floor(rng() * 28))}/${pad2(1 + Math.floor(rng() * 12))}/${1962 + Math.floor(rng() * 30)}`,
              gender: spouseFemale ? 'Nữ' : 'Nam',
              res,
            })
          } else if (res === 'TR') {
            const trFemale = rng() < 0.5
            rawMembers.push({
              name: makeName(trFemale),
              rel: 'Người thuê',
              dob: `${pad2(1 + Math.floor(rng() * 28))}/${pad2(1 + Math.floor(rng() * 12))}/${1990 + Math.floor(rng() * 12)}`,
              gender: trFemale ? 'Nữ' : 'Nam',
              res,
            })
          } else {
            const birthYear = 2000 + Math.floor(rng() * 24)
            const childFemale = rng() < 0.5
            rawMembers.push({
              name: `${surname} ${makeName(childFemale).split(' ').slice(1).join(' ')}`,
              rel: 'Con',
              dob: `${pad2(1 + Math.floor(rng() * 28))}/${pad2(1 + Math.floor(rng() * 12))}/${birthYear}`,
              gender: childFemale ? 'Nữ' : 'Nam',
              res,
              kid: birthYear > 2012,
            })
          }
        }

        const curHhId = householdId++
        const members: SeedMember[] = rawMembers.map((m, idx) => {
          const cccd = m.kid
            ? '—'
            : `0${String(10000000000 + Math.floor(rng() * 89999999999)).slice(0, 11)}`
          const reason =
            m.res === 'TV'
              ? pick(TV_REASONS)
              : m.res === 'TR'
                ? 'Thuê ở cùng chủ hộ'
                : undefined
          const range =
            m.res === 'TV'
              ? '01/09/2026 – 30/06/2027'
              : m.res === 'TR'
                ? `01/0${1 + Math.floor(rng() * 9)}/2026 – 31/12/2026`
                : undefined

          return {
            id: memberId++,
            householdId: curHhId,
            fullName: m.name,
            relationshipToHead: m.rel,
            isHouseholdHead: idx === 0,
            dateOfBirth: m.dob,
            gender: m.gender,
            identityNumber: cccd,
            status: m.res === 'TT' ? 'THUONG_TRU' : m.res === 'TR' ? 'TAM_TRU' : 'TAM_VANG',
            resCode: m.res,
            reason,
            range,
          }
        })

        const apartmentCode = `${pad2(floor)}${tower}${pad2(unit)}`
        households.push({
          id: curHhId,
          apartmentCode,
          tower,
          floor,
          areaM2: pick(AREAS),
          headOfHouseholdName: headName,
          headMemberId: members[0].id,
          moveInDate: `${pad2(1 + Math.floor(rng() * 28))}/${pad2(1 + Math.floor(rng() * 12))}/${2014 + Math.floor(rng() * 12)}`,
          status: 'DANG_O',
          femaleHead,
          members,
          priorStatus: ['D', 'D', 'D', 'D', 'D'],
          k11Status: 'D',
        })
      }
    }
  }

  const idx = shuffle(households.map((_, i) => i))
  idx.forEach((i, n) => {
    households[i].k11Status = n < 64 ? 'D' : n < 71 ? 'T' : 'C'
  })
  const owing = shuffle(idx.slice(64))
  owing.forEach((i, n) => {
    const k = n === 0 ? 5 : n === 1 ? 4 : n === 2 ? 3 : n < 8 ? 2 : n < 22 ? 1 : 0
    const end = k >= 3 ? 4 : 4 - Math.floor(rng() * (k === 2 ? 2 : 3))
    for (let j = 0; j < k; j++) {
      households[i].priorStatus[end - j] = 'C'
    }
  })

  const mandatoryFees = [
    { key: 'dv', name: 'Phí dịch vụ', unitPrice: 5000 },
    { key: 'ql', name: 'Phí quản lý', unitPrice: 7000 },
  ]

  const catalogFees: SeedFeeItem[] = [
    {
      id: 1,
      key: 'dv',
      name: 'Phí dịch vụ',
      type: 'BAT_BUOC',
      category: 'SERVICE_FEE',
      unitPrice: 5000,
      unit: 'VND/m2/thang',
      billingCycle: 'MONTHLY',
      effectiveFrom: '2026-01-01',
      status: 'HOAT_DONG',
      description: 'Vệ sinh, an ninh, chiếu sáng khu vực chung',
    },
    {
      id: 2,
      key: 'ql',
      name: 'Phí quản lý',
      type: 'BAT_BUOC',
      category: 'OTHER',
      unitPrice: 7000,
      unit: 'VND/m2/thang',
      billingCycle: 'MONTHLY',
      effectiveFrom: '2026-01-01',
      status: 'HOAT_DONG',
      description: 'Vận hành, bảo trì hệ thống kỹ thuật',
    },
    {
      id: 3,
      key: 'tm',
      name: 'Phí bảo trì thang máy',
      type: 'BAT_BUOC',
      category: 'OTHER',
      unitPrice: 2000,
      unit: 'VND/m2/thang',
      billingCycle: 'MONTHLY',
      effectiveFrom: '2025-01-01',
      status: 'NGUNG_AP_DUNG',
      description: 'Gộp vào phí quản lý từ 01/2026',
    },
    {
      id: 4,
      key: 'qd',
      name: 'Quỹ hoạt động cư dân',
      type: 'BAT_BUOC',
      category: 'OTHER',
      unitPrice: 0,
      unit: 'VND/m2/thang',
      billingCycle: 'MONTHLY',
      effectiveFrom: '2026-01-01',
      status: 'HOAT_DONG',
      description: 'Sự kiện, lễ Tết cho cư dân',
      isVoluntary: true,
    },
  ]

  const weightSum = NOV_DAILY_WEIGHTS.reduce((a, b) => a + b, 0)
  const pickDay = () => {
    let r = rng() * weightSum
    for (let i = 0; i < 16; i++) {
      r -= NOV_DAILY_WEIGHTS[i]
      if (r <= 0) return i + 1
    }
    return 16
  }

  const receipts: SeedReceipt[] = []
  shuffle(households.filter((h) => h.k11Status !== 'C')).forEach((h) => {
    const day = pickDay()
    const hour = day === 16 ? 7 + Math.floor(rng() * 2) : 7 + Math.floor(rng() * 14)
    const minute = Math.floor(rng() * 60)
    const spouse = h.members.find((m) => m.relationshipToHead === 'Vợ' || m.relationshipToHead === 'Chồng')
    receipts.push({
      id: 0,
      receiptNumber: '',
      day,
      sortKey: day * 10000 + hour * 100 + minute,
      paidAtDisplay: `${pad2(day)}/11/2026 ${pad2(hour)}:${pad2(minute)}`,
      apartmentCode: h.apartmentCode,
      payerName: spouse && rng() < 0.25 ? spouse.fullName : h.headOfHouseholdName,
      method: rng() < 0.62 ? 'Chuyển khoản' : 'Tiền mặt',
      items: mandatoryFees.map((f) => ({
        dueKey: `${h.apartmentCode}|5|${f.key}`,
        feeName: f.name,
        monthLabel: '11/2026',
        amount: h.k11Status === 'D' ? h.areaM2 * f.unitPrice : Math.round((h.areaM2 * f.unitPrice) / 2),
      })),
    })
  })

  const firstUnpaid = households.find((h) => h.k11Status === 'C')!
  receipts.push({
    id: 0,
    receiptNumber: '',
    day: 11,
    sortKey: 111015,
    paidAtDisplay: '11/11/2026 10:15',
    apartmentCode: firstUnpaid.apartmentCode,
    payerName: firstUnpaid.headOfHouseholdName,
    method: 'Tiền mặt',
    reason: 'Ghi nhầm căn hộ',
    baseCancelled: true,
    items: mandatoryFees.map((f) => ({
      dueKey: `${firstUnpaid.apartmentCode}|5|${f.key}`,
      feeName: f.name,
      monthLabel: '11/2026',
      amount: firstUnpaid.areaM2 * f.unitPrice,
    })),
  })

  receipts.sort((a, b) => a.sortKey - b.sortKey)
  receipts.forEach((r, i) => {
    r.id = i + 1
    r.receiptNumber = `PT-202611-${String(i + 1).padStart(4, '0')}`
  })

  const campaigns: SeedCampaign[] = [
    { id: 1, name: 'Vì người nghèo 2026', fromDate: '01/10/2026', toDate: '30/11/2026', baseHouseholds: 41, baseTotal: 18200000, open: true },
    { id: 2, name: 'Quỹ Biển đảo quê hương', fromDate: '01/11/2026', toDate: '31/12/2026', baseHouseholds: 17, baseTotal: 6400000, open: true },
    { id: 3, name: 'Ủng hộ đồng bào bão lũ miền Trung', fromDate: '15/09/2026', toDate: '15/10/2026', baseHouseholds: 68, baseTotal: 52500000, open: false },
    { id: 4, name: 'Tết Thiếu nhi 1/6', fromDate: '15/05/2026', toDate: '01/06/2026', baseHouseholds: 54, baseTotal: 21000000, open: false },
  ]

  const accounts: SeedAccount[] = [
    {
      id: 1,
      username: 'admin',
      fullName: 'Quản trị viên hệ thống',
      role: 'ADMIN',
      statusCode: 'A',
      status: 'ACTIVE',
      lockedUntil: null,
      lastLogin: '16/11/2026 08:02',
      mustChangePassword: false,
    },
    {
      id: 2,
      username: 'ketoan01',
      fullName: 'Nguyễn Thu Hà',
      role: 'KE_TOAN',
      statusCode: 'A',
      status: 'ACTIVE',
      lockedUntil: null,
      lastLogin: '16/11/2026 07:30',
      mustChangePassword: false,
    },
    {
      id: 3,
      username: 'ketoan02',
      fullName: 'Lý Văn Đạt',
      role: 'KE_TOAN',
      statusCode: 'I',
      status: 'INACTIVE',
      lockedUntil: null,
      lastLogin: '02/09/2026 10:11',
      mustChangePassword: false,
    },
    {
      id: 4,
      username: 'canbo01',
      fullName: 'Trịnh Hồng Nhung',
      role: 'CAN_BO_CU_DAN',
      statusCode: 'L',
      status: 'ACTIVE',
      lockedUntil: '2026-11-16T10:17:00+07:00',
      lastLogin: '16/11/2026 09:47',
      mustChangePassword: false,
    },
    {
      id: 5,
      username: 'truongbqt',
      fullName: 'Mai Xuân Phúc',
      role: 'TRUONG_BQT',
      statusCode: 'A',
      status: 'ACTIVE',
      lockedUntil: null,
      lastLogin: '15/11/2026 20:05',
      mustChangePassword: false,
    },
  ]

  const latestReceipt = receipts[receipts.length - 1]
  const cancelledReceipt = receipts.find((r) => r.baseCancelled)!

  const initialAuditLogs: SeedAuditEntry[] = [
    {
      id: 1,
      time: '16/11 08:58',
      username: 'ketoan01',
      description: `Lập phiếu ${latestReceipt.receiptNumber} cho căn ${latestReceipt.apartmentCode}`,
    },
    {
      id: 2,
      time: '15/11 16:05',
      username: 'canbo01',
      description: 'Ghi nhận tạm vắng cho 1 nhân khẩu',
    },
    {
      id: 3,
      time: '11/11 11:40',
      username: 'ketoan01',
      description: `Hủy phiếu ${cancelledReceipt.receiptNumber} · Ghi nhầm căn hộ`,
    },
    {
      id: 4,
      time: '02/11 08:00',
      username: 'admin',
      description: 'Tắt tài khoản ketoan02',
    },
    {
      id: 5,
      time: '01/11 00:00',
      username: 'Hệ thống',
      description: 'Sinh phí kỳ 11/2026 cho 96 căn',
    },
  ]

  cachedDataset = {
    households,
    mandatoryFees,
    catalogFees,
    receipts,
    campaigns,
    accounts,
    initialAuditLogs,
  }
  return cachedDataset
}

export function buildDemoUser(username: string): User {
  const clean = username.trim()
  const dataset = getSeedDataset()
  const matched = dataset.accounts.find((a) => a.username.toLowerCase() === clean.toLowerCase())
  if (matched) {
    return {
      id: matched.id,
      username: matched.username,
      fullName: matched.fullName,
      role: matched.role,
      status: matched.status,
      lockedUntil: matched.lockedUntil,
      mustChangePassword: false,
      createdAt: '2026-01-01T00:00:00+07:00',
    }
  }
  if (clean.toLowerCase() === 'moi01') {
    return {
      id: 99,
      username: 'moi01',
      fullName: 'Cán bộ mới',
      role: 'ADMIN',
      status: 'ACTIVE',
      lockedUntil: null,
      mustChangePassword: true,
      createdAt: '2026-11-16T08:00:00+07:00',
    }
  }
  return {
    id: 1,
    username: clean || 'admin',
    fullName: clean || 'Quản trị viên',
    role: 'ADMIN',
    status: 'ACTIVE',
    lockedUntil: null,
    mustChangePassword: false,
    createdAt: '2026-01-01T00:00:00+07:00',
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  KE_TOAN: 'Kế toán',
  CAN_BO_CU_DAN: 'Cán bộ cư dân',
  TRUONG_BQT: 'Trưởng BQT',
  CU_DAN: 'Cư dân / người thuê',
}

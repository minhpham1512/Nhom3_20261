import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { LiveHouseholdsPage } from './LiveHouseholdsPage'
import type { SeedMember, TowerCode } from '../bluemoon/seed'
import { normalizeSearchText } from '../bluemoon/format'
import { KpiStrip, PageHeader, SearchInput, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'

type TowerFilter = 'all' | TowerCode

function countResidency(members: SeedMember[]) {
  return {
    TT: members.filter((m) => m.resCode === 'TT').length,
    TR: members.filter((m) => m.resCode === 'TR').length,
    TV: members.filter((m) => m.resCode === 'TV').length,
  }
}

const RES_META = [
  { key: 'TT' as const, label: 'Thường trú', colorVar: 'var(--res-tt)' },
  { key: 'TR' as const, label: 'Tạm trú', colorVar: 'var(--res-tr)' },
  { key: 'TV' as const, label: 'Tạm vắng', colorVar: 'var(--res-tv)' },
]

/** Đăng nhập thật dùng API; chế độ demo dùng dữ liệu mẫu. */
export const HouseholdsPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  return liveMode ? <LiveHouseholdsPage /> : <DemoHouseholdsPage />
}

const DemoHouseholdsPage: React.FC = () => {
  const { households, flash } = useBlueMoon()
  const navigate = useNavigate()

  const [tower, setTower] = useState<TowerFilter>('all')
  const [query, setQuery] = useState('')

  const allMembers = useMemo(
    () => households.flatMap((h) => h.members.map((m) => ({ ...m, tower: h.tower }))),
    [households],
  )
  const allRes = useMemo(() => countResidency(allMembers), [allMembers])

  const residencyColumns = useMemo(() => {
    const scopes: Array<{ key: TowerFilter; label: string; hhCount: number }> = [
      { key: 'all', label: 'Toàn chung cư', hhCount: 96 },
      { key: 'A', label: 'Tòa A', hhCount: 32 },
      { key: 'B', label: 'Tòa B', hhCount: 32 },
      { key: 'C', label: 'Tòa C', hhCount: 32 },
    ]
    return scopes.map((scope) => {
      const members =
        scope.key === 'all' ? allMembers : allMembers.filter((m) => m.tower === scope.key)
      const counts = countResidency(members)
      const total = members.length
      return {
        ...scope,
        total,
        segments: RES_META.map((r) => ({
          ...r,
          count: counts[r.key],
          width: `${total > 0 ? (counts[r.key] / total) * 100 : 0}%`,
        })),
      }
    })
  }, [allMembers])

  const filteredHouseholds = useMemo(() => {
    const qNorm = normalizeSearchText(query)
    return households.filter(
      (h) =>
        (tower === 'all' || h.tower === tower) &&
        (!qNorm || normalizeSearchText(`${h.apartmentCode} ${h.headOfHouseholdName}`).includes(qNorm)),
    )
  }, [households, query, tower])

  return (
    <>
      <PageHeader
        title="Hộ & cư dân"
        subtitle={`96 căn · ${allMembers.length} nhân khẩu`}
        actions={[
          {
            label: 'Thêm hộ',
            primary: true,
            onClick: () => flash('Biểu mẫu thêm hộ chưa có trong bản mẫu này'),
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Căn hộ',
            value: '96',
            sub: '3 tòa · tầng 2–17',
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Nhân khẩu',
            value: String(allMembers.length),
            sub: `trung bình ${(allMembers.length / 96).toFixed(1).replace('.', ',')} người/căn`,
            icon: CircleCheck,
            tone: 'success',
          },
          {
            label: 'Tạm trú',
            value: String(allRes.TR),
            sub: 'người đang tạm trú',
            icon: Clock,
            tone: 'warning',
          },
          {
            label: 'Tạm vắng',
            value: String(allRes.TV),
            sub: 'người đang tạm vắng',
            icon: TriangleAlert,
            tone: 'danger',
          },
        ]}
      />

      {/* Cơ cấu cư trú */}
      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-divider)] px-[18px] py-[12px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">Cơ cấu cư trú</h2>
          <span className="flex flex-wrap gap-[14px] text-[12px] text-[var(--text-secondary-strong)]">
            {RES_META.map((r) => (
              <span key={r.key} className="flex items-center gap-[6px]">
                <span
                  className="h-[9px] w-[9px] rounded-full"
                  style={{ backgroundColor: r.colorVar }}
                />
                {r.label} · <b className="font-semibold text-[var(--text-primary)]">{allRes[r.key]}</b>
              </span>
            ))}
          </span>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(215px,1fr))]">
          {residencyColumns.map((col) => (
            <div
              key={col.key}
              className="flex flex-col gap-[10px] border-r border-b border-[var(--line-divider)] px-[18px] py-[16px]"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {col.label}
                </span>
                <span className="text-[12px] text-[var(--text-secondary)]">
                  <b className="text-[15px] text-[var(--text-primary)]">{col.total}</b> người ·{' '}
                  {col.hhCount} căn
                </span>
              </div>
              <div className="flex h-[10px] gap-[2px] overflow-hidden rounded-full">
                {col.segments.map((s) => (
                  <span key={s.key} style={{ width: s.width, backgroundColor: s.colorVar }} />
                ))}
              </div>
              <div className="flex gap-[14px] text-[12px] text-[var(--text-secondary)]">
                {col.segments.map((s) => (
                  <span key={s.key}>
                    {s.label} <b className="font-semibold text-[var(--text-primary)]">{s.count}</b>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bảng danh sách hộ */}
      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc tòa"
            value={tower}
            onChange={setTower}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'A', label: 'Tòa A' },
              { value: 'B', label: 'Tòa B' },
              { value: 'C', label: 'Tòa C' },
            ]}
          />

          <SearchInput
            ariaLabel="Tìm hộ"
            value={query}
            onChange={setQuery}
            placeholder="Tìm căn, chủ hộ…"
          />
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Danh sách hộ" className="min-w-[820px]">
            <div
              role="row"
              className="grid h-[36px] grid-cols-[96px_minmax(160px,1.4fr)_96px_96px_minmax(150px,1fr)_130px_20px] items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]"
            >
              <span>Căn</span>
              <span>Chủ hộ</span>
              <span className="text-right">Nhân khẩu</span>
              <span className="text-right">Diện tích</span>
              <span>Cư trú</span>
              <span>Phí kỳ 11</span>
              <span />
            </div>

            {filteredHouseholds.map((h) => {
              const rc = countResidency(h.members)
              const resSummary =
                [rc.TR ? `${rc.TR} tạm trú` : '', rc.TV ? `${rc.TV} tạm vắng` : '']
                  .filter(Boolean)
                  .join(' · ') || 'Thường trú'
              const hasTemp = rc.TR > 0 || rc.TV > 0
              const badge =
                h.k11ComputedStatus === 'D'
                  ? { tone: 'success' as const, label: 'Nộp đủ' }
                  : h.k11ComputedStatus === 'T'
                    ? { tone: 'warning' as const, label: 'Nộp thiếu' }
                    : { tone: 'danger' as const, label: 'Chưa nộp' }

              return (
                <button
                  key={h.apartmentCode}
                  type="button"
                  role="row"
                  onClick={() => navigate(`/households/${h.apartmentCode}`)}
                  className="grid h-[46px] w-full grid-cols-[96px_minmax(160px,1.4fr)_96px_96px_minmax(150px,1fr)_130px_20px] items-center gap-[12px] border-0 border-b border-[var(--line-row)] bg-[var(--bg-surface)] px-[16px] text-left text-[14px] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
                >
                  <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                    {h.apartmentCode}
                  </b>
                  <span className="truncate text-[var(--text-primary)]">
                    {h.headOfHouseholdName}
                  </span>
                  <span className="text-right text-[var(--text-primary)] tabular-nums">
                    {h.members.length}
                  </span>
                  <span className="text-right text-[var(--text-secondary-strong)] tabular-nums">
                    {h.areaM2} m²
                  </span>
                  <span
                    className={
                      hasTemp
                        ? 'text-[13px] text-[var(--text-primary)]'
                        : 'text-[13px] text-[var(--text-muted)]'
                    }
                  >
                    {resSummary}
                  </span>
                  <span>
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </span>
                  <ChevronRight className="h-[14px] w-[14px] text-[#A7AEBB]" />
                </button>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}

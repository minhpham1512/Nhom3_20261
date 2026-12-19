import React from 'react'
import { niceCeiling } from '../bluemoon/format'

export interface LineChartCardProps {
  title: string
  values: number[]
  lo?: number
  hi?: number
  formatTick: (n: number) => string
  xLabels: string[]
  latestShort: string
  vsText?: string
}

/** Biểu đồ đường SVG: hệ tọa độ 600×200 co giãn theo khung, chấm tròn ở điểm cuối. */
export const LineChartCard: React.FC<LineChartCardProps> = ({
  title,
  values,
  lo = 0,
  hi: hiProp,
  formatTick,
  xLabels,
  latestShort,
  vsText,
}) => {
  const hi = hiProp ?? niceCeiling(Math.max(...values))
  const n = values.length
  const pt = (v: number, i: number) => [
    n > 1 ? (i / (n - 1)) * 600 : 300,
    200 - ((v - lo) / (hi - lo || 1)) * 200,
  ]
  const path = values
    .map((v, i) => {
      const [x, y] = pt(v, i)
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  const [lx, ly] = pt(values[n - 1], n - 1)
  const [fx] = pt(values[0], 0)
  const area = `${path} L${lx.toFixed(1)} 200 L${fx.toFixed(1)} 200 Z`
  const yTicks = [formatTick(hi), formatTick((hi + lo) / 2), formatTick(lo)]

  return (
    <div className="flex flex-col gap-[8px] border-r border-b border-[var(--line-divider)] px-[18px] pt-[16px] pb-[14px]">
      <div className="flex items-baseline justify-between gap-[8px]">
        <span className="text-[13px] font-semibold text-[var(--text-primary)]">{title}</span>
        <span className="text-[12px] whitespace-nowrap text-[var(--text-secondary)]">
          <b className="text-[13px] text-[var(--text-primary)]">{latestShort}</b>
          {vsText ? ` · ${vsText}` : ''}
        </span>
      </div>

      <div className="relative h-[170px]">
        <div className="absolute inset-0 flex flex-col justify-between">
          {yTicks.map((t, idx) => (
            <div key={`${t}-${idx}`} className="flex h-[14px] items-center gap-[6px]">
              <span className="flex-1 border-t border-[var(--line-row)]" />
              <span className="w-[40px] text-right text-[11px] text-[var(--text-muted)]">{t}</span>
            </div>
          ))}
        </div>

        <div className="absolute top-[7px] right-[46px] bottom-[7px] left-0">
          <svg
            viewBox="0 0 600 200"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <path d={area} fill="#1A4EBA" fillOpacity="0.07" />
            <path
              d={path}
              fill="none"
              stroke="var(--chart-primary)"
              strokeWidth="1.75"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute -mt-[4px] -ml-[4px] h-[8px] w-[8px] rounded-full bg-[#1A4EBA]"
            style={{
              left: `${(lx / 6).toFixed(2)}%`,
              top: `${(ly / 2).toFixed(2)}%`,
              boxShadow: '0 0 0 2px var(--chart-dot-ring)',
            }}
          />
        </div>
      </div>

      <div className="flex justify-between pr-[46px] text-[11px] text-[var(--text-muted)]">
        {xLabels.map((lbl) => (
          <span key={lbl}>{lbl}</span>
        ))}
      </div>
    </div>
  )
}

import React, { useId } from 'react'

/** Logo BlueMoon: chữ "b" xanh cắt bởi vầng trăng lưỡi liềm xanh lá, kèm chữ "bluemoon". */
export const BlueMoonLogo: React.FC<{ size: number; textSize: number; color: string }> = ({ size, textSize, color }) => {
  // Mỗi logo cần mask riêng: trang có hai logo (header, footer) nên id phải khác nhau
  const maskId = useId()
  return (
    <span className="flex items-center gap-[6px]">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
            <rect x="0" y="0" width="64" height="64" fill="#fff" />
            <circle cx="22" cy="41" r="14" fill="#000" />
          </mask>
        </defs>
        <circle cx="30" cy="43" r="15" fill="#4CAF4F" mask={`url(#${maskId})`} />
        <path
          d="M18 10V54M18 10H29a11 11 0 0 1 0 22H18"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="font-['Poppins'] leading-none font-extrabold tracking-[-0.05em] whitespace-nowrap"
        style={{ fontSize: textSize, color }}
      >
        bluemoon
      </span>
    </span>
  )
}

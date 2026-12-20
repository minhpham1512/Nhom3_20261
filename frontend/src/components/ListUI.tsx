import React from 'react'

/** Nút Trước/Sau dưới danh sách; ẩn khi chỉ có một trang. */
export const Pager: React.FC<{
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
}> = ({ page, pageSize, total, onChange }) => {
  const pages = Math.ceil(total / pageSize)
  if (pages <= 1) return null
  const cls =
    'h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <div className="flex items-center justify-end gap-[10px] border-t border-[var(--line-divider)] px-[20px] py-[12px] text-[13px] text-[var(--text-secondary)]">
      <button type="button" className={cls} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Trước
      </button>
      Trang {page}/{pages}
      <button type="button" className={cls} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Sau
      </button>
    </div>
  )
}

/** Chế độ demo chạy không có backend nên các trang chỉ dùng API không có dữ liệu. */
export const LiveOnlyNotice: React.FC = () => (
  <p className="m-0 rounded-[10px] bg-[var(--bg-surface)] p-[20px] text-[14px] text-[var(--text-secondary)]">
    Trang này cần đăng nhập thật, không có trong chế độ demo.
  </p>
)

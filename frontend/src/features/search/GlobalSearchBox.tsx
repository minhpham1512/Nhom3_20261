import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'

/** Ô tìm kiếm trên thanh đầu trang: Enter thì mở trang /search; phím "/" để nhảy vào ô. */
export const GlobalSearchBox: React.FC = () => {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = value.trim()
    if (!q) return
    navigate(`/search?q=${encodeURIComponent(q)}`)
    setValue('')
    inputRef.current?.blur()
  }

  return (
    <form role="search" onSubmit={submit} className="min-w-0 flex-1 sm:max-w-[360px]">
      <label className="flex h-[34px] items-center gap-[8px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px]">
        <Search className="h-[15px] w-[15px] shrink-0 text-[var(--text-muted)]" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Tìm hộ hoặc nhân khẩu"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Tìm căn, họ tên, CCCD…"
          maxLength={100}
          className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        <kbd className="hidden rounded-[4px] border border-[var(--line-input)] px-[5px] text-[11px] text-[var(--text-muted)] sm:inline">
          /
        </kbd>
      </label>
    </form>
  )
}

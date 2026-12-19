import { useLayoutEffect, type RefObject } from 'react'

/** Kiểu hiện dần khi cuộn tới; CSS tương ứng nằm trong index.css. */
export type RevealKind = 'up' | 'down' | 'left' | 'right' | 'zoom' | 'flip' | 'drop'

/** Thuộc tính gắn lên phần tử muốn hiện dần, có thể trễ `delay` ms để chạy so le. */
export const reveal = (kind: RevealKind = 'up', delay = 0) => ({
  'data-reveal': kind,
  ...(delay ? { 'data-reveal-delay': String(delay) } : {}),
})

/** Thời gian chuyển động trong CSS (0.8s) cộng thêm chút dư. */
const DURATION_MS = 900

/**
 * Gắn data-motion cho gốc rồi theo dõi các phần tử [data-reveal] bên trong: vào khung nhìn thì
 * đánh dấu data-shown để chạy chuyển động. Chạy xong thì gỡ data-reveal để phần tử dùng lại
 * transition riêng của nó (hover...). Phần tử thêm vào sau (đổi vai trò, dữ liệu tải xong) cũng
 * được theo dõi. Chỉ dùng thuộc tính data-*, không đụng className/style mà React quản lý.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  // Layout effect: ẩn phần tử trước lần vẽ đầu, tránh nháy hiện-ẩn-hiện.
  useLayoutEffect(() => {
    const el = root.current
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!el || reduced || !('IntersectionObserver' in window)) return
    el.setAttribute('data-motion', '')
    const timers = new Set<number>()

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const target = e.target as HTMLElement
          io.unobserve(target)
          const delay = Number(target.dataset.revealDelay) || 0
          if (delay) target.style.transitionDelay = `${delay}ms`
          target.setAttribute('data-shown', '')
          const t = window.setTimeout(() => {
            timers.delete(t)
            target.style.transitionDelay = ''
            target.removeAttribute('data-reveal')
          }, delay + DURATION_MS)
          timers.add(t)
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    )

    const watch = (node: Element) => {
      if (node.matches('[data-reveal]:not([data-shown])')) io.observe(node)
      node.querySelectorAll('[data-reveal]:not([data-shown])').forEach((n) => io.observe(n))
    }
    watch(el)

    const mo = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof Element && watch(n))
    })
    mo.observe(el, { childList: true, subtree: true })

    return () => {
      io.disconnect()
      mo.disconnect()
      timers.forEach((t) => window.clearTimeout(t))
      el.removeAttribute('data-motion')
    }
  }, [root])
}

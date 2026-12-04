import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { PageLoading } from '../components/BlueMoonUI'

/**
 * Mỗi trang là một file JS riêng, chỉ tải khi mở trang đó (code splitting).
 * Các trang dùng named export nên đổi sang dạng { default } mà React.lazy cần.
 */
export function lazyPage<K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
): ReactNode {
  const Page = lazy(async () => ({ default: (await load())[name] as ComponentType }))
  return (
    <Suspense fallback={<PageLoading />}>
      <Page />
    </Suspense>
  )
}

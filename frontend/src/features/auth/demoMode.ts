/**
 * Chế độ demo (đăng nhập và dữ liệu mẫu khi không có backend) chỉ bật khi chạy `npm run dev`
 * VÀ đặt VITE_DEMO_AUTH=true trong frontend/.env.local. Bản build luôn tắt.
 */
export const DEMO_AUTH_ENABLED = import.meta.env.DEV && import.meta.env.VITE_DEMO_AUTH === 'true'

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from '../features/theme/ThemeProvider'
import { AuthProvider } from '../features/auth/AuthContext'
import { BlueMoonProvider } from '../features/bluemoon/BlueMoonContext'
import { ProtectedRoute } from '../features/auth/ProtectedRoute'
import { LoginPage } from '../features/auth/LoginPage'
import { ForceChangePasswordPage } from '../features/auth/ForceChangePasswordPage'
import { AuthLayout } from '../layouts/AuthLayout'
import { MainLayout } from '../layouts/MainLayout'
import { appRoutes } from './routes'
import { lazyPage } from './lazyPage'

const landingPage = lazyPage(() => import('../features/landing/LandingPage'), 'LandingPage')
const householdDetailPage = lazyPage(
  () => import('../features/households/HouseholdDetailPage'),
  'HouseholdDetailPage',
)
const searchPage = lazyPage(() => import('../features/search/SearchPage'), 'SearchPage')

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <BlueMoonProvider>
            <Routes>
              {/* Trang giới thiệu công khai, không cần đăng nhập */}
              <Route path="/" element={landingPage} />

              <Route element={<AuthLayout />}>
                <Route path="/login" element={<LoginPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AuthLayout />}>
                  <Route path="/force-change-password" element={<ForceChangePasswordPage />} />
                </Route>
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<MainLayout />}>
                  <Route path="/billing" element={<Navigate to="/ledger" replace />} />
                  {appRoutes.map((route) => (
                    <Route
                      key={route.path}
                      element={<ProtectedRoute allowedRoles={route.roles} />}
                    >
                      <Route path={route.path} element={route.element} />
                    </Route>
                  ))}
                  <Route
                    element={
                      <ProtectedRoute
                        allowedRoles={['ADMIN', 'KE_TOAN', 'CAN_BO_CU_DAN', 'TRUONG_BQT']}
                      />
                    }
                  >
                    <Route path="/households/:apartmentCode" element={householdDetailPage} />
                    <Route path="/search" element={searchPage} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BlueMoonProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default App

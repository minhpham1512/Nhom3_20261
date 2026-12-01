import { createContext, useContext } from 'react'
import type { LoginRequest, User } from '@shared'

export interface AuthContextType {
  user: User | null
  isLoading: boolean
  isDemoSession: boolean
  login: (payload: LoginRequest, remember?: boolean) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  completeDemoPasswordChange: () => void
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

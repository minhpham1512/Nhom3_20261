import React, { useCallback, useEffect, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { api } from '../../lib/client'
import { getApiErrorBody } from '../../lib/errors'
import type { AuthResponse, LoginRequest, User } from '@shared'
import { buildDemoUser } from '../bluemoon/seed'
import { AuthContext } from './useAuth'

const DEMO_SESSION_KEY = 'bluemoon-demo-user'

function readSavedDemoUser(): User | null {
  try {
    const raw = window.sessionStorage.getItem(DEMO_SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as User
  } catch {
    return null
  }
}

function writeSavedDemoUser(user: User | null) {
  try {
    if (user) {
      window.sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(user))
    } else {
      window.sessionStorage.removeItem(DEMO_SESSION_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Only falls back to demo mode when the backend auth endpoints aren't running or
 * the branch still uses the temporary X-Dev-Role stub (`code === 'UNAUTHORIZED'`).
 * Real credential errors (`INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `VALIDATION_ERROR`)
 * are never bypassed.
 */
function isBackendAuthUnavailable(err: unknown): boolean {
  if (!isAxiosError(err)) return false
  if (!err.response) return true
  const status = err.response.status
  const body = getApiErrorBody(err)
  if (status === 404 || status === 502 || status === 503 || status === 504) return true
  if (status === 500 && !body?.code) return true
  if (status === 401 && body?.code === 'UNAUTHORIZED') return true
  return false
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => readSavedDemoUser())
  const [isDemoSession, setIsDemoSession] = useState<boolean>(() => Boolean(readSavedDemoUser()))
  const [isLoading, setIsLoading] = useState<boolean>(() => !readSavedDemoUser())

  const refreshUser = useCallback(async () => {
    const savedDemo = readSavedDemoUser()
    if (savedDemo) {
      setUser(savedDemo)
      setIsDemoSession(true)
      setIsLoading(false)
      return
    }
    try {
      const res = await api.get<User>('/me')
      setUser(res.data)
      setIsDemoSession(false)
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (readSavedDemoUser()) return
    let active = true
    api
      .get<User>('/me')
      .then((res) => {
        if (!active) return
        setUser(res.data)
        setIsDemoSession(false)
      })
      .catch(() => {
        if (!active) return
        setUser(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (payload: LoginRequest): Promise<User> => {
    try {
      const res = await api.post<AuthResponse>('/auth/login', payload)
      const loggedUser = res.data.user
      writeSavedDemoUser(null)
      setIsDemoSession(false)
      setUser(loggedUser)
      return loggedUser
    } catch (err) {
      if (!isBackendAuthUnavailable(err)) {
        throw err
      }
      const demoUser = buildDemoUser(payload.username)
      if (demoUser.status === 'INACTIVE') {
        const disabledErr = new Error('Tài khoản đã bị vô hiệu hóa.') as Error & {
          demoCode?: string
        }
        disabledErr.demoCode = 'INVALID_CREDENTIALS'
        throw disabledErr
      }
      if (demoUser.lockedUntil && new Date(demoUser.lockedUntil).getTime() > Date.now()) {
        const lockedErr = new Error('Tài khoản đang bị tạm khóa.') as Error & {
          demoCode?: string
          lockedUntil?: string
        }
        lockedErr.demoCode = 'ACCOUNT_LOCKED'
        lockedErr.lockedUntil = demoUser.lockedUntil
        throw lockedErr
      }
      writeSavedDemoUser(demoUser)
      setIsDemoSession(true)
      setUser(demoUser)
      return demoUser
    }
  }, [])

  const logout = useCallback(async () => {
    if (!isDemoSession) {
      try {
        await api.post('/auth/logout')
      } catch {
        // Ignore logout error if session already expired
      }
    }
    writeSavedDemoUser(null)
    setIsDemoSession(false)
    setUser(null)
  }, [isDemoSession])

  const completeDemoPasswordChange = useCallback(() => {
    setUser((prev) => {
      if (!prev) return prev
      const next: User = { ...prev, mustChangePassword: false }
      if (isDemoSession) writeSavedDemoUser(next)
      return next
    })
  }, [isDemoSession])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isDemoSession,
        login,
        logout,
        refreshUser,
        completeDemoPasswordChange,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('classpulse_user')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => localStorage.getItem('classpulse_token'))
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('classpulse_token')))

  const refreshUser = useCallback(async () => {
    const saved = localStorage.getItem('classpulse_token')
    if (!saved) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const { data } = await api.get('/auth/me')
      setUser(data.user)
      localStorage.setItem('classpulse_user', JSON.stringify(data.user))
    } catch {
      localStorage.removeItem('classpulse_token')
      localStorage.removeItem('classpulse_user')
      setToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
  }, [refreshUser])

  const login = async (email, password, role) => {
    const payload = { email, password }
    if (role) payload.role = role
    const { data } = await api.post('/auth/login', payload)
    localStorage.setItem('classpulse_token', data.token)
    localStorage.setItem('classpulse_user', JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  const register = async (form) => {
    const { data } = await api.post('/auth/register', form)
    localStorage.setItem('classpulse_token', data.token)
    localStorage.setItem('classpulse_user', JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Ignore network errors on stateless logout
    }
    localStorage.removeItem('classpulse_token')
    localStorage.removeItem('classpulse_user')
    setToken(null)
    setUser(null)
  }

  const updateUserLocal = (updated) => {
    setUser(updated)
    localStorage.setItem('classpulse_user', JSON.stringify(updated))
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser, updateUserLocal }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

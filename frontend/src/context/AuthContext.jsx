import { createContext, useContext, useState, useCallback } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const stored = localStorage.getItem('user')
  const [user, setUser] = useState(stored ? JSON.parse(stored) : null)
  const [mustChangePassword, setMustChangePassword] = useState(
    localStorage.getItem('must_change_password') === 'true'
  )

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('token', data.access_token)
    const userData = { name: data.name, role: data.role, email }
    localStorage.setItem('user', JSON.stringify(userData))
    const mcp = !!data.must_change_password
    localStorage.setItem('must_change_password', String(mcp))
    setUser(userData)
    setMustChangePassword(mcp)
    return userData
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('must_change_password')
    setUser(null)
    setMustChangePassword(false)
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await api.post('/auth/change-password', {
      current_password: currentPassword,
      new_password:     newPassword,
    })
    localStorage.setItem('must_change_password', 'false')
    setMustChangePassword(false)
  }, [])

  return (
    <AuthContext.Provider value={{ user, login, logout, changePassword, mustChangePassword }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

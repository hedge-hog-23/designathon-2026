import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import { useAuth } from '../context/AuthContext'
import { KeyRound, Loader2, Eye, EyeOff, AlertTriangle } from 'lucide-react'

function ChangePasswordModal() {
  const { changePassword, logout } = useAuth()
  const [form, setForm]     = useState({ current: '', next: '', confirm: '' })
  const [show, setShow]     = useState({ current: false, next: false })
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState('')
  const [done, setDone]     = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (form.next !== form.confirm) { setError('New passwords do not match'); return }
    if (form.next.length < 8)       { setError('Password must be at least 8 characters'); return }
    setLoading(true)
    setError('')
    try {
      await changePassword(form.current, form.next)
      setDone(true)
    } catch (err) {
      setError(err.response?.data?.detail ?? 'Failed to change password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Change Your Password</h2>
              <p className="text-xs text-amber-600">Your account was created with a default password. Please set a new one.</p>
            </div>
          </div>
        </div>

        {done ? (
          <div className="p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-3">
              <KeyRound className="w-7 h-7 text-emerald-500" />
            </div>
            <h3 className="font-bold text-slate-800 mb-1">Password Changed!</h3>
            <p className="text-sm text-slate-500 mb-4">Your password has been updated successfully.</p>
            <button onClick={() => window.location.reload()} className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700">
              Continue
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {[
              { key: 'current', label: 'Current Password (Password123!)',  showKey: 'current' },
              { key: 'next',    label: 'New Password',                     showKey: 'next'    },
              { key: 'confirm', label: 'Confirm New Password',             showKey: 'next'    },
            ].map(({ key, label, showKey }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
                <div className="relative">
                  <input
                    type={show[showKey] ? 'text' : 'password'}
                    value={form[key]}
                    onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                    required
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="••••••••"
                  />
                  <button type="button" onClick={() => setShow(p => ({ ...p, [showKey]: !p[showKey] }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {show[showKey] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}

            {error && (
              <p className="text-sm text-red-500 bg-red-50 px-3 py-2 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={logout}
                className="flex-1 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm hover:bg-slate-50">
                Logout
              </button>
              <button type="submit" disabled={loading}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Saving…' : 'Set New Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default function Layout() {
  const { mustChangePassword } = useAuth()

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 bg-slate-50 overflow-auto">
        <Outlet />
      </main>
      {mustChangePassword && <ChangePasswordModal />}
    </div>
  )
}

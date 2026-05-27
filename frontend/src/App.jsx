import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Referrals from './pages/Referrals'
import NewReferral from './pages/NewReferral'
import Interns from './pages/Interns'
import InternDetail from './pages/InternDetail'
import Chatbot from './pages/Chatbot'
import EmailComposer from './pages/EmailComposer'
import Reports from './pages/Reports'
import SignNDA from './pages/SignNDA'
import CertificateView from './pages/CertificateView'

function PrivateRoute({ children, roles }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return children
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      {/* Full-screen standalone pages — have their own layout */}
      <Route path="/sign-nda/:id"    element={<PrivateRoute><SignNDA /></PrivateRoute>} />
      <Route path="/certificate/:id" element={<PrivateRoute><CertificateView /></PrivateRoute>} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="referrals"     element={<PrivateRoute roles={['hr','admin','program_owner','referrer','mentor']}><Referrals /></PrivateRoute>} />
        <Route path="referrals/new" element={<PrivateRoute roles={['hr','admin','program_owner','referrer']}><NewReferral /></PrivateRoute>} />
        <Route path="interns"       element={<PrivateRoute roles={['hr','admin','program_owner','mentor','it','security']}><Interns /></PrivateRoute>} />
        <Route path="interns/:id"   element={<PrivateRoute roles={['hr','admin','program_owner','mentor','it','security']}><InternDetail /></PrivateRoute>} />
        <Route path="chatbot"       element={<Chatbot />} />
        <Route path="email"         element={<PrivateRoute roles={['hr','admin','program_owner']}><EmailComposer /></PrivateRoute>} />
        <Route path="reports"       element={<PrivateRoute roles={['hr','admin','program_owner','legal']}><Reports /></PrivateRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

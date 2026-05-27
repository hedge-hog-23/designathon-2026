import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  LayoutDashboard, Users, UserPlus, Bot, Mail,
  BarChart3, LogOut, GraduationCap, ClipboardList,
  ClipboardCheck, BookOpen,
} from 'lucide-react'

const ALL_LINKS = {
  dashboard:    { to: '/',          icon: LayoutDashboard, label: 'Dashboard',      end: true  },
  referrals:    { to: '/referrals', icon: ClipboardList,   label: 'Referrals',      end: false },
  myReferrals:  { to: '/referrals', icon: ClipboardList,   label: 'My Referrals',   end: false },
  interns:      { to: '/interns',   icon: Users,           label: 'Interns',        end: false },
  myInterns:    { to: '/interns',   icon: Users,           label: 'My Interns',     end: false },
  myOnboarding: { to: '/',          icon: ClipboardCheck,  label: 'My Onboarding',  end: true  },
  email:        { to: '/email',     icon: Mail,            label: 'Email Composer', end: false },
  chatbot:      { to: '/chatbot',   icon: Bot,             label: 'HR Assistant',   end: false },
  reports:      { to: '/reports',   icon: BarChart3,       label: 'Reports',        end: false },
}

const NAV_BY_ROLE = {
  hr:            ['dashboard', 'referrals', 'interns', 'email', 'chatbot', 'reports'],
  admin:         ['dashboard', 'referrals', 'interns', 'email', 'chatbot', 'reports'],
  program_owner: ['dashboard', 'referrals', 'interns', 'email', 'chatbot', 'reports'],
  referrer:      ['myReferrals', 'chatbot'],
  mentor:        ['dashboard', 'referrals', 'myInterns', 'chatbot'],
  intern:        ['myOnboarding', 'chatbot'],
  it:            ['dashboard', 'interns', 'chatbot'],
  security:      ['dashboard', 'interns', 'chatbot'],
  legal:         ['dashboard', 'reports', 'chatbot'],
}

const SHOW_NEW_REFERRAL = ['hr', 'admin', 'referrer']

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const role = user?.role ?? 'referrer'
  const linkKeys = NAV_BY_ROLE[role] ?? NAV_BY_ROLE.referrer

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const roleLabel = {
    hr:            'Human Resources',
    admin:         'Administrator',
    program_owner: 'Program Owner',
    referrer:      'Employee — Referrer',
    mentor:        'Employee — Mentor',
    intern:        'Intern / Candidate',
    it:            'IT / AD Team',
    security:      'Admin & Security',
    legal:         'Legal & Compliance',
  }[role] ?? role

  return (
    <aside className="w-64 min-h-screen bg-slate-900 flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-700/50">
        <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center flex-shrink-0">
          <GraduationCap className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-white font-bold text-sm leading-tight">Hexaware</p>
          <p className="text-slate-400 text-xs">Internship Platform</p>
        </div>
      </div>

      {/* Role pill */}
      <div className="px-4 pt-3 pb-1">
        <span className="block w-full text-center text-xs px-3 py-1 rounded-full bg-slate-800 text-slate-400 truncate">
          {roleLabel}
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-3 space-y-0.5">
        {linkKeys.map(key => {
          const { to, icon: Icon, label, end } = ALL_LINKS[key]
          return (
            <NavLink
              key={key}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </NavLink>
          )
        })}
      </nav>

      {/* New referral CTA — only for roles that can submit */}
      {SHOW_NEW_REFERRAL.includes(role) && (
        <div className="px-3 pb-3">
          <NavLink
            to="/referrals/new"
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            New Referral
          </NavLink>
        </div>
      )}

      {/* User footer */}
      <div className="border-t border-slate-700/50 px-4 py-3 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
          {user?.name?.[0]?.toUpperCase() ?? 'U'}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white text-xs font-medium truncate">{user?.name}</p>
          <p className="text-slate-400 text-xs capitalize">{role}</p>
        </div>
        <button onClick={handleLogout} className="text-slate-500 hover:text-slate-300 transition-colors">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  )
}

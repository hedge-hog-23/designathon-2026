import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import {
  Users, ClipboardList, UserCheck, Clock, CheckCircle,
  Loader2, RefreshCw, Plus, ChevronRight, Award,
  AlertTriangle, BookOpen, ClipboardCheck, Mail, Shield, FileText,
  Zap, Server, Lock, Scale, ShieldCheck, Key,
} from 'lucide-react'
import api from '../api/client'
import { downloadFile } from '../api/download'
import { useAuth } from '../context/AuthContext'
import StatusBadge from '../components/StatusBadge'

const PIE_COLORS = ['#6366f1','#8b5cf6','#06b6d4','#10b981','#f59e0b','#ef4444']

// ─────────────────────────────────────────────────────────
// HR / ADMIN / PROGRAM OWNER VIEW
// ─────────────────────────────────────────────────────────
function HRDashboard() {
  const { user } = useAuth()
  const [stats, setStats]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)

  async function load() {
    setLoading(true)
    try { const { data } = await api.get('/dashboard/stats'); setStats(data.data) }
    catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function seed() {
    setSeeding(true)
    try { await api.post('/dashboard/seed'); await load() }
    finally { setSeeding(false) }
  }

  useEffect(() => { load() }, [])

  if (loading) return <Spinner />

  const t        = stats?.totals   ?? {}
  const pipeline = stats?.pipeline ?? []
  const activity = stats?.activity ?? []
  const sla      = stats?.sla      ?? {}
  const pie      = pipeline.filter(p => p.count > 0)

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Welcome back, {user?.name?.split(' ')[0]} 👋</h1>
          <p className="text-slate-500 mt-1 text-sm">{fmtDate(new Date())}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={seed} disabled={seeding} className="flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 disabled:opacity-60">
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Seed Demo Data
          </button>
          <Link to="/referrals/new" className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg font-medium transition-colors">
            <Plus className="w-4 h-4" /> New Referral
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        <KPICard icon={ClipboardList} label="Total Referrals"  value={t.referrals  ?? 0} color="indigo" />
        <KPICard icon={UserCheck}    label="Active Interns"    value={t.active     ?? 0} color="green"  />
        <KPICard icon={Clock}        label="In Onboarding"     value={t.onboarding ?? 0} color="amber"  />
        <KPICard icon={CheckCircle}  label="Completed"         value={t.completed  ?? 0} color="purple" />
      </div>

      {/* SLA row */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <SLACard label="NDA Compliance" value={`${sla.nda_compliance_pct ?? 0}%`} target="Target: 100%" pct={sla.nda_compliance_pct ?? 0} color="emerald" />
        <SLACard label="Avg Cycle Time" value={`${sla.avg_cycle_days ?? 0} days`} target="Referral → Ready" />
        <SLACard label="Pending NDA"    value={t.pending_nda ?? 0} target="Awaiting signature" warn={t.pending_nda > 0} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-6 mb-8">
        <ChartCard title="Referral Pipeline">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={pipeline} barSize={22}>
              <XAxis dataKey="stage" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="count" fill="#6366f1" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Status Distribution">
          {pie.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={pie} dataKey="count" nameKey="stage" cx="50%" cy="50%" outerRadius={75}>
                  {pie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          ) : <Empty text="No data yet — seed demo data" />}
        </ChartCard>
      </div>

      {/* Activity */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-slate-700 text-sm">Recent Activity</h3>
          <Link to="/referrals" className="text-xs text-indigo-600 hover:underline">View all</Link>
        </div>
        {activity.length === 0 ? <Empty text="No activity yet" /> : (
          <div className="space-y-3">
            {activity.map((a, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-2 h-2 rounded-full bg-indigo-400 mt-2 flex-shrink-0" />
                <div>
                  <p className="text-sm text-slate-700 font-medium">{a.action}</p>
                  <p className="text-xs text-slate-400">{a.entity} #{a.entity_id} · {a.at ? new Date(a.at).toLocaleString() : ''}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// REFERRER VIEW
// ─────────────────────────────────────────────────────────
function ReferrerDashboard() {
  const { user } = useAuth()
  const [refs, setRefs]       = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/referrals/')
      .then(r => setRefs(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const counts = {
    total:      refs.length,
    submitted:  refs.filter(r => r.status === 'submitted').length,
    approved:   refs.filter(r => ['approved','onboarding','active'].includes(r.status)).length,
    active:     refs.filter(r => r.status === 'active').length,
    rejected:   refs.filter(r => r.status === 'rejected').length,
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">My Referrals</h1>
          <p className="text-slate-500 mt-1 text-sm">Track candidates you have referred</p>
        </div>
        <Link to="/referrals/new" className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg font-medium">
          <Plus className="w-4 h-4" /> Refer Someone
        </Link>
      </div>

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-4 gap-4 mb-8">
            <KPICard icon={ClipboardList} label="Total Referred"  value={counts.total}     color="indigo" />
            <KPICard icon={Clock}         label="Under Review"    value={counts.submitted}  color="amber"  />
            <KPICard icon={UserCheck}     label="Approved"        value={counts.approved}   color="green"  />
            <KPICard icon={Users}         label="Active Interns"  value={counts.active}     color="purple" />
          </div>

          {/* Tip banner */}
          <div className="mb-6 p-4 bg-indigo-50 border border-indigo-100 rounded-xl flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-indigo-800">How referrals work</p>
              <p className="text-xs text-indigo-600 mt-0.5">Submit a referral with the candidate's resume. AI will parse it automatically. HR reviews and progresses the application. You'll be the primary contact for your candidate.</p>
            </div>
          </div>

          {/* Referral list */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-700 text-sm">Your Submissions</h3>
              <Link to="/referrals" className="text-xs text-indigo-600 hover:underline flex items-center gap-0.5">
                View all <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {refs.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No referrals yet — refer your first candidate!</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Candidate</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Project</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Applied</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {refs.slice(0, 8).map(r => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-800">{r.candidate_name}</p>
                        <p className="text-xs text-slate-400">{r.candidate_email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{r.project_title}</td>
                      <td className="px-5 py-3.5 text-slate-400 text-xs">{r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}</td>
                      <td className="px-5 py-3.5"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// MENTOR VIEW
// ─────────────────────────────────────────────────────────
function MentorDashboard() {
  const { user } = useAuth()
  const [interns, setInterns] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/interns/')
      .then(r => {
        const mine = r.data.data.filter(i =>
          i.mentor_email?.toLowerCase() === user?.email?.toLowerCase() ||
          i.mentor_name?.toLowerCase()  === user?.name?.toLowerCase()
        )
        setInterns(mine)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const active    = interns.filter(i => i.status === 'active').length
  const onboarding = interns.filter(i => i.status === 'onboarding').length
  const completed = interns.filter(i => i.status === 'completed').length

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">My Interns</h1>
        <p className="text-slate-500 mt-1 text-sm">Candidates you are mentoring</p>
      </div>

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-3 gap-4 mb-8">
            <KPICard icon={Users}       label="Active"      value={active}     color="green"  />
            <KPICard icon={Clock}       label="Onboarding"  value={onboarding} color="amber"  />
            <KPICard icon={CheckCircle} label="Completed"   value={completed}  color="purple" />
          </div>

          {/* Guide */}
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-emerald-800">Your responsibilities as Mentor</p>
              <p className="text-xs text-emerald-700 mt-0.5">Define the project scope, guide the intern through their work, confirm the start date, and sign off on their completion at the end of the internship.</p>
            </div>
          </div>

          {interns.length === 0 ? (
            <div className="bg-white border border-slate-100 rounded-xl py-16 text-center text-slate-400">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No interns assigned to you yet</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {interns.map(intern => (
                <Link key={intern.id} to={`/interns/${intern.id}`} className="bg-white border border-slate-100 shadow-sm rounded-xl p-5 hover:shadow-md hover:border-indigo-200 transition-all">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                        {intern.candidate_name?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{intern.candidate_name}</p>
                        <p className="text-xs text-slate-400">{intern.candidate_email}</p>
                      </div>
                    </div>
                    <StatusBadge status={intern.status} />
                  </div>
                  <p className="text-xs text-slate-600 font-medium mb-1">{intern.project_title}</p>
                  <p className="text-xs text-slate-400">{intern.start_date} → {intern.end_date}</p>
                  {intern.status === 'onboarding' && (
                    <div className="mt-3">
                      <StatusBadge status={intern.onboarding_status} />
                    </div>
                  )}
                  <div className="flex items-center justify-end mt-3 text-xs text-indigo-600 hover:underline">
                    View details <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// INTERN / CANDIDATE VIEW
// ─────────────────────────────────────────────────────────
function InternDashboard() {
  const { user } = useAuth()
  const [intern, setIntern]   = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/interns/')
      .then(r => {
        const me = r.data.data.find(i =>
          i.candidate_email?.toLowerCase() === user?.email?.toLowerCase()
        )
        setIntern(me ?? null)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const STEPS = [
    { key: 'joining_form', label: 'Complete Joining Form',     desc: 'Fill in your personal, education, and ID details', done: i => i.joining_form_status === 'submitted' },
    { key: 'nda',          label: 'Sign NDA',                  desc: 'Review and digitally sign your Non-Disclosure Agreement', done: i => i.nda_status === 'signed' },
    { key: 'id',           label: 'Non-Worker ID',             desc: 'HR will create your ID within 1 business day', done: i => !!i.non_worker_id },
    { key: 'ad',           label: 'Receive AD Credentials',    desc: 'IT will provision your Active Directory account', done: i => i.ad_status === 'created' },
    { key: 'access',       label: 'Site Access & Badge',       desc: 'Admin/Security will grant building access', done: i => i.site_access_granted },
  ]

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Welcome, {user?.name?.split(' ')[0]}! 🎓</h1>
        <p className="text-slate-500 mt-1 text-sm">Track your onboarding progress below</p>
      </div>

      {loading ? <Spinner /> : !intern ? (
        <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto mb-4">
            <ClipboardCheck className="w-7 h-7 text-indigo-400" />
          </div>
          <h2 className="font-semibold text-slate-700 mb-2">Application In Progress</h2>
          <p className="text-sm text-slate-500">Your referral is being reviewed by HR. You'll receive an email once approved and onboarding begins.</p>
          <div className="mt-4 p-3 bg-amber-50 border border-amber-100 rounded-lg text-xs text-amber-700 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            Make sure your referrer submitted using your exact email: <strong>{user?.email}</strong>
          </div>
        </div>
      ) : (
        <>
          {/* Profile card */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5 mb-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xl font-bold flex-shrink-0">
                {intern.candidate_name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-bold text-slate-800">{intern.candidate_name}</p>
                <p className="text-xs text-slate-500 mt-0.5">{intern.project_title} · {intern.department}</p>
              </div>
              <StatusBadge status={intern.status} />
            </div>
            <div className="grid grid-cols-3 gap-3 mt-4 text-xs text-slate-500">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-slate-400">Mentor</p>
                <p className="font-medium text-slate-700 mt-0.5">{intern.mentor_name}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-slate-400">Start Date</p>
                <p className="font-medium text-slate-700 mt-0.5">{intern.start_date ?? '—'}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-slate-400">Non-Worker ID</p>
                <p className="font-medium text-slate-700 mt-0.5">{intern.non_worker_id ?? 'Pending'}</p>
              </div>
            </div>
          </div>

          {/* Onboarding checklist */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-semibold text-slate-800">Onboarding Steps</h2>
              <span className="text-sm text-slate-500">{STEPS.filter(s => s.done(intern)).length}/5 done</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-6">
              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(STEPS.filter(s => s.done(intern)).length / 5) * 100}%` }} />
            </div>
            <div className="space-y-3">
              {STEPS.map((step, i) => {
                const done = step.done(intern)
                const isActive = !done && (i === 0 || STEPS[i-1].done(intern))
                const canSignNDA = isActive && step.key === 'nda' && intern.nda_status === 'sent'
                return (
                  <div key={step.key} className={`flex items-start gap-4 p-4 rounded-xl border ${done ? 'border-emerald-100 bg-emerald-50' : isActive ? 'border-indigo-200 bg-indigo-50' : 'border-slate-100 opacity-50'}`}>
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${done ? 'bg-emerald-500 text-white' : isActive ? 'bg-indigo-500 text-white' : 'bg-slate-200 text-slate-400'}`}>
                      {done ? '✓' : i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${done ? 'text-emerald-700' : isActive ? 'text-indigo-700' : 'text-slate-500'}`}>{step.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{step.desc}</p>
                      {isActive && !canSignNDA && (
                        <p className="text-xs text-indigo-600 font-medium mt-1.5">← Current step — HR will reach out shortly</p>
                      )}
                      {canSignNDA && (
                        <Link
                          to={`/sign-nda/${intern.id}`}
                          className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition-colors"
                        >
                          <Shield className="w-3.5 h-3.5" /> Sign NDA Now
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {intern.status === 'active' && (
              <div className="mt-4 p-4 bg-emerald-50 border border-emerald-100 rounded-xl text-center">
                <p className="font-semibold text-emerald-700">🎉 You're all set!</p>
                <p className="text-xs text-emerald-600 mt-1">Onboarding complete. Reach out to <strong>{intern.mentor_name}</strong> to begin your project.</p>
              </div>
            )}
          </div>

          {/* Certificate card — shown when certificate is issued */}
          {intern.certificate_issued && (
            <div className="mt-4 bg-white border border-amber-200 shadow-sm rounded-xl p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center flex-shrink-0">
                  <Award className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <p className="font-semibold text-slate-800">Your Certificate is Ready! 🎓</p>
                  <p className="text-xs text-slate-500 mt-0.5">Internship completion certificate issued by HR</p>
                </div>
              </div>
              <div className="flex gap-2 mt-2">
                <Link
                  to={`/certificate/${intern.id}`}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" /> View Certificate
                </Link>
                <button
                  onClick={() => downloadFile(`/interns/${intern.id}/certificate/download`, `Certificate_${intern.candidate_name}.pdf`)}
                  className="flex items-center gap-2 px-4 py-2 border border-slate-200 text-slate-600 text-xs rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <Award className="w-3.5 h-3.5 text-amber-500" /> Download PDF
                </button>
              </div>
            </div>
          )}

          {/* Contact box */}
          <div className="mt-4 bg-white border border-slate-100 shadow-sm rounded-xl p-5 flex items-center gap-4">
            <Mail className="w-5 h-5 text-indigo-500 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-700">Need help?</p>
              <p className="text-xs text-slate-400">Contact your mentor <strong>{intern.mentor_name}</strong> at {intern.mentor_email}</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// PROGRAM OWNER VIEW
// ─────────────────────────────────────────────────────────
function ProgramOwnerDashboard() {
  const [stats, setStats]       = useState(null)
  const [breaches, setBreaches] = useState([])
  const [loading, setLoading]   = useState(true)
  const [escalating, setEscalating] = useState(null)

  async function load() {
    setLoading(true)
    try {
      const [s, b] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/sla-breaches'),
      ])
      setStats(s.data.data)
      setBreaches(b.data.data.breaches ?? [])
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function escalate(internId) {
    setEscalating(internId)
    try { await api.post(`/notifications/escalate/${internId}`) }
    finally { setEscalating(null) }
  }

  useEffect(() => { load() }, [])
  if (loading) return <Spinner />

  const t   = stats?.totals ?? {}
  const sla = stats?.sla    ?? {}

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Program Governance</h1>
        <p className="text-slate-500 mt-1 text-sm">SLA monitoring, breach escalations and compliance tracking</p>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <KPICard icon={ClipboardList} label="Total Referrals" value={t.referrals  ?? 0} color="indigo" />
        <KPICard icon={UserCheck}     label="Active Interns"  value={t.active     ?? 0} color="green"  />
        <KPICard icon={Clock}         label="In Onboarding"   value={t.onboarding ?? 0} color="amber"  />
        <KPICard icon={CheckCircle}   label="Completed"       value={t.completed  ?? 0} color="purple" />
      </div>

      <div className="grid grid-cols-3 gap-4 mb-8">
        <SLACard label="NDA Compliance" value={`${sla.nda_compliance_pct ?? 0}%`} target="Target: 100%" pct={sla.nda_compliance_pct ?? 0} />
        <SLACard label="Pending NDA"    value={t.pending_nda ?? 0} target="Awaiting signature" warn={t.pending_nda > 0} />
        <SLACard label="Avg Cycle Time" value={`${sla.avg_cycle_days ?? 0}d`} target="Referral → Ready" />
      </div>

      {/* SLA Breaches */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            <h3 className="font-semibold text-slate-700 text-sm">
              SLA Breaches &amp; Escalations ({breaches.length})
            </h3>
          </div>
          <button onClick={load} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>
        {breaches.length === 0 ? (
          <div className="py-12 text-center">
            <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No SLA breaches — all on track ✓</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {breaches.map((b, i) => (
              <div key={i} className={`flex items-start justify-between gap-4 px-5 py-4 ${b.severity === 'critical' ? 'bg-red-50' : 'bg-amber-50'}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${b.severity === 'critical' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {b.severity.toUpperCase()}
                    </span>
                    <span className="text-xs text-slate-500">{b.breach_type.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-800">{b.candidate}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{b.detail}</p>
                </div>
                <button
                  onClick={() => escalate(b.intern_id)}
                  disabled={escalating === b.intern_id}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {escalating === b.intern_id
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <Zap className="w-3 h-3 text-amber-500" />}
                  Escalate
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// IT / AD TEAM VIEW
// ─────────────────────────────────────────────────────────
function ITDashboard() {
  const [interns, setInterns]   = useState([])
  const [loading, setLoading]   = useState(true)
  const [actioning, setActioning] = useState(null)

  async function load() {
    setLoading(true)
    try { const { data } = await api.get('/interns/'); setInterns(data.data) }
    catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function createID(id) {
    setActioning(`id-${id}`)
    try { await api.post(`/non-worker-id/${id}/create`); await load() }
    finally { setActioning(null) }
  }

  async function provisionAD(id) {
    setActioning(`ad-${id}`)
    try { await api.post(`/ad/${id}/provision`); await load() }
    finally { setActioning(null) }
  }

  async function deactivateAD(id) {
    setActioning(`deact-${id}`)
    try { await api.post(`/ad/${id}/deactivate`); await load() }
    finally { setActioning(null) }
  }

  useEffect(() => { load() }, [])

  const active     = ['onboarding', 'active', 'extended']
  const needsID    = interns.filter(i => !i.non_worker_id && active.includes(i.status))
  const needsAD    = interns.filter(i => i.non_worker_id && i.ad_status === 'pending' && active.includes(i.status))
  const needsDeact = interns.filter(i => i.status === 'completed' && i.ad_status === 'created')

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">AD Account Management</h1>
        <p className="text-slate-500 mt-1 text-sm">Provision Non-Worker IDs and Active Directory accounts for interns</p>
      </div>

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-3 gap-4 mb-8">
            <KPICard icon={Key}           label="Pending ID Creation"   value={needsID.length}    color="amber"  />
            <KPICard icon={Server}        label="Pending AD Provision"  value={needsAD.length}    color="indigo" />
            <KPICard icon={AlertTriangle} label="Pending Deactivation"  value={needsDeact.length} color="purple" />
          </div>

          <WorkQueue
            title={`Non-Worker ID Creation (${needsID.length})`}
            emptyText="All non-worker IDs created ✓"
            dot="amber"
            rows={needsID}
            renderAction={i => (
              <button
                onClick={() => createID(i.id)}
                disabled={actioning === `id-${i.id}`}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {actioning === `id-${i.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Key className="w-3 h-3" />}
                Create ID
              </button>
            )}
          />

          <WorkQueue
            title={`AD Account Provisioning (${needsAD.length})`}
            emptyText="All AD accounts provisioned ✓"
            dot="indigo"
            rows={needsAD}
            renderAction={i => (
              <button
                onClick={() => provisionAD(i.id)}
                disabled={actioning === `ad-${i.id}`}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {actioning === `ad-${i.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Server className="w-3 h-3" />}
                Provision AD
              </button>
            )}
          />

          <WorkQueue
            title={`AD Deactivation Required (${needsDeact.length})`}
            emptyText="No accounts pending deactivation ✓"
            dot="red"
            rows={needsDeact}
            renderAction={i => (
              <button
                onClick={() => deactivateAD(i.id)}
                disabled={actioning === `deact-${i.id}`}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {actioning === `deact-${i.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lock className="w-3 h-3" />}
                Deactivate
              </button>
            )}
          />
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// ADMIN & SECURITY VIEW
// ─────────────────────────────────────────────────────────
function SecurityDashboard() {
  const [interns, setInterns] = useState([])
  const [loading, setLoading] = useState(true)
  const [granting, setGranting] = useState(null)

  async function load() {
    setLoading(true)
    try { const { data } = await api.get('/interns/'); setInterns(data.data) }
    catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function grantAccess(id) {
    setGranting(id)
    try {
      await api.patch(`/interns/${id}/onboarding`, { step: 'site_access', value: 'granted' })
      await load()
    } finally { setGranting(null) }
  }

  useEffect(() => { load() }, [])

  const active    = ['onboarding', 'active', 'extended']
  const pending   = interns.filter(i => !i.site_access_granted && active.includes(i.status))
  const grantedCt = interns.filter(i =>  i.site_access_granted && i.status !== 'completed').length

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Site Access &amp; Badges</h1>
        <p className="text-slate-500 mt-1 text-sm">Grant building access and photo badges to onboarding interns</p>
      </div>

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-3 gap-4 mb-8">
            <KPICard icon={Clock}       label="Pending Access"  value={pending.length} color="amber"  />
            <KPICard icon={ShieldCheck} label="Access Granted"  value={grantedCt}      color="green"  />
            <KPICard icon={Users}       label="Active Interns"  value={interns.filter(i => i.status === 'active').length} color="indigo" />
          </div>

          <WorkQueue
            title={`Pending Site Access (${pending.length})`}
            emptyText="All active interns have site access and badges ✓"
            dot="amber"
            rows={pending}
            renderAction={i => (
              <button
                onClick={() => grantAccess(i.id)}
                disabled={granting === i.id}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {granting === i.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
                Grant Access
              </button>
            )}
          />

          {grantedCt > 0 && (
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-500 flex-shrink-0" />
              <p className="text-sm text-emerald-700">
                <strong>{grantedCt}</strong> intern{grantedCt !== 1 ? 's' : ''} currently have active site access and valid badges.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// LEGAL / COMPLIANCE VIEW
// ─────────────────────────────────────────────────────────
function LegalDashboard() {
  const [interns, setInterns] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/interns/')
      .then(r => setInterns(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const relevant  = interns.filter(i => ['onboarding','active','extended','completed'].includes(i.status))
  const signed    = relevant.filter(i => i.nda_status === 'signed').length
  const sent      = relevant.filter(i => i.nda_status === 'sent').length
  const notSent   = relevant.filter(i => !i.nda_status || i.nda_status === 'not_sent').length
  const pct       = relevant.length > 0 ? Math.round((signed / relevant.length) * 100) : 0

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">NDA &amp; Compliance</h1>
        <p className="text-slate-500 mt-1 text-sm">NDA execution tracking and data retention compliance overview</p>
      </div>

      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-4 gap-4 mb-6">
            <KPICard icon={Scale}         label="NDA Compliance"     value={`${pct}%`}       color="indigo" />
            <KPICard icon={CheckCircle}   label="Signed"             value={signed}           color="green"  />
            <KPICard icon={Clock}         label="Awaiting Signature" value={sent}             color="amber"  />
            <KPICard icon={AlertTriangle} label="Not Issued"         value={notSent}          color="purple" />
          </div>

          {/* Compliance bar */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5 mb-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-slate-700">Overall NDA Compliance</p>
              <p className="text-sm font-bold text-slate-800">{pct}%</p>
            </div>
            <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-400' : 'bg-red-400'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 mt-2">{signed} of {relevant.length} active / onboarding interns have executed the NDA</p>
          </div>

          {/* NDA table */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-500" />
              <h3 className="font-semibold text-slate-700 text-sm">NDA Status by Intern</h3>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Intern</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Department</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">NDA Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {relevant.map(i => (
                  <tr key={i.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-800">{i.candidate_name}</p>
                      <p className="text-xs text-slate-400">{i.candidate_email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{i.department}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={i.nda_status ?? 'not_sent'} /></td>
                    <td className="px-5 py-3.5 text-right">
                      {i.nda_status === 'signed' && (
                        <button
                          onClick={() => downloadFile(`/nda/${i.id}/download`, `NDA_${i.candidate_name}.pdf`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                          <FileText className="w-3 h-3 text-indigo-500" /> Download
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// SHARED COMPONENTS
// ─────────────────────────────────────────────────────────
function Spinner() {
  return (
    <div className="flex items-center justify-center py-24">
      <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
    </div>
  )
}

function Empty({ text }) {
  return <p className="text-slate-400 text-sm text-center py-8">{text}</p>
}

/** Reusable work-queue table used by IT and Security dashboards */
function WorkQueue({ title, emptyText, dot, rows, renderAction }) {
  const dotColors = { amber: 'bg-amber-400', indigo: 'bg-indigo-400', red: 'bg-red-400', emerald: 'bg-emerald-400' }
  return (
    <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden mb-6">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColors[dot] ?? dotColors.indigo}`} />
        <h3 className="font-semibold text-slate-700 text-sm">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <div className="py-10 text-center text-slate-400 text-sm">{emptyText}</div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Intern</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Department</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Start Date</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {rows.map(i => (
              <tr key={i.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3.5">
                  <p className="font-medium text-slate-800">{i.candidate_name}</p>
                  <p className="text-xs text-slate-400">{i.non_worker_id ?? i.candidate_email}</p>
                </td>
                <td className="px-5 py-3.5 text-slate-600">{i.department}</td>
                <td className="px-5 py-3.5 text-slate-400 text-xs">{i.start_date ?? '—'}</td>
                <td className="px-5 py-3.5 text-right">{renderAction(i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

const tooltipStyle = { borderRadius: 8, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontSize: 12 }

function fmtDate(d) {
  return d.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}

function KPICard({ icon: Icon, label, value, color = 'indigo' }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green:  'bg-emerald-50 text-emerald-600',
    amber:  'bg-amber-50 text-amber-600',
    purple: 'bg-purple-50 text-purple-600',
  }
  return (
    <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5 flex items-start gap-4">
      <div className={`p-2.5 rounded-xl flex-shrink-0 ${colors[color]}`}><Icon className="w-5 h-5" /></div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-800 mt-0.5">{value}</p>
      </div>
    </div>
  )
}

function SLACard({ label, value, target, pct, color = 'indigo', warn }) {
  return (
    <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
      <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">{label}</p>
      <p className={`text-3xl font-bold ${warn ? 'text-amber-500' : 'text-slate-800'}`}>{value}</p>
      <p className="text-xs text-slate-400 mt-1">{target}</p>
      {pct !== undefined && (
        <div className="mt-3 h-2 bg-slate-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

function ChartCard({ title, children }) {
  return (
    <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
      <h3 className="font-semibold text-slate-700 text-sm mb-4">{title}</h3>
      {children}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// ENTRY POINT — picks the right view by role
// ─────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user } = useAuth()
  const role = user?.role

  if (role === 'referrer')       return <ReferrerDashboard />
  if (role === 'mentor')         return <MentorDashboard />
  if (role === 'intern')         return <InternDashboard />
  if (role === 'program_owner')  return <ProgramOwnerDashboard />
  if (role === 'it')             return <ITDashboard />
  if (role === 'security')       return <SecurityDashboard />
  if (role === 'legal')          return <LegalDashboard />
  return <HRDashboard />   // hr, admin
}

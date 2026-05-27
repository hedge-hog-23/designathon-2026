import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Plus, Loader2, AlertTriangle, ClipboardList, CheckCircle, XCircle, Cpu, ArrowRight, X, Sparkles, BookOpen, Briefcase, Star } from 'lucide-react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import StatusBadge from '../components/StatusBadge'

const STATUSES = ['', 'submitted', 'ai_reviewed', 'mentor_approved', 'approved', 'onboarding', 'active', 'extended', 'completed', 'rejected']

export default function Referrals() {
  const { user } = useAuth()
  const navigate  = useNavigate()
  const [referrals, setReferrals]     = useState([])
  const [loading, setLoading]         = useState(true)
  const [search, setSearch]           = useState('')
  const [status, setStatus]           = useState('')
  const [updating, setUpdating]       = useState(null)
  const [reviewModal, setReviewModal] = useState(null)
  const [loadingReview, setLoadingReview] = useState(false)
  const [actionError, setActionError] = useState('')

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get('/referrals/', { params: status ? { status } : {} })
      setReferrals(data.data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [status])

  async function changeStatus(id, newStatus) {
    setUpdating(id)
    setActionError('')
    try {
      await api.patch(`/referrals/${id}/status`, { status: newStatus })
      await load()
    } catch (err) {
      setActionError(err.response?.data?.detail ?? 'Failed to update status. Please try again.')
    } finally {
      setUpdating(null)
    }
  }

  async function openAIReview(referral) {
    setLoadingReview(true)
    try {
      const { data } = await api.get(`/referrals/${referral.id}`)
      const r = data.data
      setReviewModal({
        id: r.id,
        name: r.candidate_name,
        parsed_resume: r.parsed_resume,
        ai_confidence: r.ai_confidence,
      })
    } catch {
      setReviewModal({
        id: referral.id,
        name: referral.candidate_name,
        parsed_resume: referral.parsed_resume,
        ai_confidence: referral.ai_confidence,
      })
    } finally {
      setLoadingReview(false)
    }
  }

  async function confirmAIReview() {
    if (!reviewModal) return
    setUpdating(reviewModal.id)
    setActionError('')
    try {
      await api.patch(`/referrals/${reviewModal.id}/status`, { status: 'ai_reviewed' })
      setReviewModal(null)
      await load()
    } catch (err) {
      setActionError(err.response?.data?.detail ?? 'Failed to confirm AI review.')
    } finally {
      setUpdating(null)
    }
  }

  // Mentors only see their own referrals
  const visibleReferrals = user?.role === 'mentor'
    ? referrals.filter(r => r.mentor_email === user.email)
    : referrals

  const filtered = visibleReferrals.filter(r =>
    r.candidate_name?.toLowerCase().includes(search.toLowerCase()) ||
    r.candidate_email?.toLowerCase().includes(search.toLowerCase()) ||
    r.project_title?.toLowerCase().includes(search.toLowerCase())
  )

  // Per-role action map
  function getActions(rowStatus) {
    const role = user?.role
    if (role === 'mentor') {
      const map = {
        submitted:   [{ label: 'Run AI Review',  next: null,             icon: Cpu,          cls: 'text-slate-600 border-slate-200 hover:bg-slate-50',                                aiReview: true }],
        ai_reviewed: [
          { label: 'Approve', next: 'mentor_approved', icon: CheckCircle, cls: 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100' },
          { label: 'Reject',  next: 'rejected',        icon: XCircle,     cls: 'text-red-600    border-red-200    bg-red-50    hover:bg-red-100' },
        ],
      }
      return map[rowStatus] ?? []
    }
    if (['hr', 'admin', 'program_owner'].includes(role)) {
      const map = {
        submitted:       [{ label: 'Run AI Review',    next: null,          icon: Cpu,          cls: 'text-slate-600 border-slate-200 hover:bg-slate-50', aiReview: true }],
        mentor_approved: [
          { label: 'Final Approve', next: 'approved',  icon: CheckCircle,  cls: 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100' },
          { label: 'Reject',        next: 'rejected',  icon: XCircle,      cls: 'text-red-600    border-red-200    bg-red-50    hover:bg-red-100' },
        ],
        approved:        [{ label: 'Start Onboarding', next: 'onboarding', icon: ArrowRight,   cls: 'text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100' }],
        active:          [{ label: 'Mark Complete',     next: 'completed',  icon: CheckCircle,  cls: 'text-purple-700 border-purple-200 bg-purple-50 hover:bg-purple-100' }],
        extended:        [{ label: 'Mark Complete',     next: 'completed',  icon: CheckCircle,  cls: 'text-purple-700 border-purple-200 bg-purple-50 hover:bg-purple-100' }],
      }
      return map[rowStatus] ?? []
    }
    return []
  }

  const canCreate = ['hr', 'admin', 'program_owner', 'referrer'].includes(user?.role)

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Referrals</h1>
          <p className="text-slate-500 text-sm mt-1">{filtered.length} referral{filtered.length !== 1 ? 's' : ''}</p>
        </div>
        {canCreate && (
          <Link
            to="/referrals/new"
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> New Referral
          </Link>
        )}
      </div>

      {/* Error Banner */}
      {actionError && (
        <div className="flex items-center gap-2 px-4 py-3 mb-4 bg-red-50 border border-red-100 rounded-xl text-sm text-red-600">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button onClick={() => setActionError('')} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, project…"
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={status}
          onChange={e => setStatus(e.target.value)}
          className="px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        >
          {STATUSES.map(s => (
            <option key={s} value={s}>{s ? s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'All Statuses'}</option>
          ))}
        </select>
      </div>

      {/* ── AI Review Modal ── */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-indigo-600" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 text-base">AI Resume Analysis</h2>
                  <p className="text-xs text-slate-500">{reviewModal.name}</p>
                </div>
              </div>
              <button onClick={() => setReviewModal(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {!reviewModal.parsed_resume ? (
                <div className="text-center py-10 text-slate-400">
                  <Cpu className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">No resume data available.</p>
                  <p className="text-xs mt-1">This referral was submitted without a resume upload.</p>
                </div>
              ) : (
                <>
                  {/* AI Confidence */}
                  {reviewModal.ai_confidence != null && (
                    <div className="flex items-center gap-3 p-3 bg-indigo-50 rounded-xl">
                      <Star className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium text-indigo-700">AI Confidence Score</span>
                          <span className="text-xs font-bold text-indigo-700">{(reviewModal.ai_confidence * 100).toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 bg-indigo-200 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${reviewModal.ai_confidence * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Summary */}
                  {reviewModal.parsed_resume.summary && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Summary</h3>
                      <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl">{reviewModal.parsed_resume.summary}</p>
                    </div>
                  )}

                  {/* Skills */}
                  {reviewModal.parsed_resume.skills?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Skills
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {reviewModal.parsed_resume.skills.map((s, i) => (
                          <span key={i} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs border border-indigo-100">{s}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Role Suggestions */}
                  {reviewModal.parsed_resume.role_suggestions?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5" /> Suggested Roles
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {reviewModal.parsed_resume.role_suggestions.map((s, i) => (
                          <span key={i} className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs border border-emerald-100">{s}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Education */}
                  {reviewModal.parsed_resume.education?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" /> Education
                      </h3>
                      <div className="space-y-2">
                        {reviewModal.parsed_resume.education.map((e, i) => (
                          <div key={i} className="p-3 border border-slate-100 rounded-xl bg-slate-50/60">
                            <p className="text-sm font-medium text-slate-800">{e.degree}{e.field ? ` — ${e.field}` : ''}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{e.institution}</p>
                            {(e.start_year || e.end_year) && (
                              <p className="text-xs text-slate-400 mt-0.5">{e.start_year}{e.end_year ? ` – ${e.end_year}` : ''}{e.grade ? ` · ${e.grade}` : ''}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Experience */}
                  {reviewModal.parsed_resume.experience?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5" /> Experience
                      </h3>
                      <div className="space-y-2">
                        {reviewModal.parsed_resume.experience.map((e, i) => (
                          <div key={i} className="p-3 border border-slate-100 rounded-xl bg-slate-50/60">
                            <p className="text-sm font-medium text-slate-800">{e.role} <span className="text-slate-400 font-normal">@ {e.company}</span></p>
                            {e.duration && <p className="text-xs text-slate-400 mt-0.5">{e.duration}</p>}
                            {e.description && <p className="text-xs text-slate-600 mt-1 leading-relaxed">{e.description}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Projects */}
                  {reviewModal.parsed_resume.projects?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Projects</h3>
                      <div className="space-y-2">
                        {reviewModal.parsed_resume.projects.map((p, i) => (
                          <div key={i} className="p-3 border border-slate-100 rounded-xl bg-slate-50/60">
                            <p className="text-sm font-medium text-slate-800">{p.title}</p>
                            {p.description && <p className="text-xs text-slate-600 mt-1 leading-relaxed">{p.description}</p>}
                            {p.technologies?.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {p.technologies.map((t, j) => (
                                  <span key={j} className="px-2 py-0.5 bg-slate-200 text-slate-600 rounded text-xs">{t}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Certifications */}
                  {reviewModal.parsed_resume.certifications?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Certifications</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {reviewModal.parsed_resume.certifications.map((c, i) => (
                          <span key={i} className="px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-xs border border-amber-100">{c}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50 rounded-b-2xl">
              <button
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
              <button
                onClick={confirmAIReview}
                disabled={updating === reviewModal?.id}
                className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl disabled:opacity-50 transition-colors"
              >
                {updating === reviewModal?.id
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <CheckCircle className="w-4 h-4" />}
                Confirm AI Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No referrals found</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Candidate</th>
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Project</th>
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Mentor</th>
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Dates</th>
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Status</th>
                <th className="text-left px-5 py-3.5 font-medium text-slate-500 text-xs uppercase tracking-wide">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(r => (
                <tr key={r.id} className="hover:bg-slate-50/70 cursor-pointer" onClick={() => r.intern_id && navigate(`/interns/${r.intern_id}`)}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                        {r.candidate_name?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-slate-800 flex items-center gap-1.5">
                          {r.candidate_name}
                          {r.is_duplicate && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" title="Possible duplicate" />}
                        </p>
                        <p className="text-slate-400 text-xs">{r.candidate_email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-slate-700 font-medium text-sm">{r.project_title}</p>
                    <p className="text-slate-400 text-xs">{r.department}</p>
                  </td>
                  <td className="px-5 py-4 text-slate-600 text-sm">{r.mentor_name}</td>
                  <td className="px-5 py-4 text-slate-500 text-xs whitespace-nowrap">
                    {r.start_date && <>{r.start_date}<br /><span className="text-slate-400">→ {r.end_date}</span></>}
                  </td>
                  <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                    <div className="flex flex-col gap-1.5">
                      {getActions(r.status).map(({ label, next, icon: Icon, cls, aiReview }) => (
                        <button
                          key={label}
                          disabled={updating === r.id || loadingReview}
                          onClick={() => aiReview ? openAIReview(r) : changeStatus(r.id, next)}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap disabled:opacity-50 transition-colors ${cls}`}
                        >
                          {(updating === r.id || (loadingReview && aiReview))
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Icon className="w-3 h-3 flex-shrink-0" />}
                          {label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

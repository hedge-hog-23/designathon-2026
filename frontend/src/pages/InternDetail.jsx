import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ChevronLeft, Loader2, CheckCircle, Circle, Clock, Award, Mail, FileText, ExternalLink, Shield, BellRing, AlertTriangle } from 'lucide-react'
import api from '../api/client'
import { downloadFile } from '../api/download'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'

const ONBOARDING_STEPS = [
  { key: 'joining_form', label: 'Joining Form',   desc: 'Digital joining form submitted by candidate',      advanceValue: 'submitted',    currentField: 'joining_form_status', doneValue: 'submitted' },
  { key: 'nda',          label: 'NDA Signed',      desc: 'NDA issued and signed by candidate',               advanceValue: 'signed',       currentField: 'nda_status',          doneValue: 'signed'    },
  { key: 'id_creation',  label: 'Non-Worker ID',   desc: 'Non-Worker ID created by HR (SLA: 1 business day)', advanceValue: 'created',     currentField: 'non_worker_id',       doneValue: 'truthy'    },
  { key: 'ad_account',   label: 'AD Account',      desc: 'Active Directory account provisioned by IT',       advanceValue: 'created',      currentField: 'ad_status',           doneValue: 'created'   },
  { key: 'site_access',  label: 'Site Access',     desc: 'Badge and site access granted by Admin/Security',  advanceValue: 'granted',      currentField: 'site_access_granted', doneValue: true        },
]

function isDone(intern, step) {
  if (step.doneValue === 'truthy') return !!intern[step.currentField]
  if (step.doneValue === true)     return intern[step.currentField] === true
  return intern[step.currentField] === step.doneValue
}

export default function InternDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const canManageNDA   = ['hr', 'admin', 'program_owner'].includes(user?.role)
  const canEscalate    = ['hr', 'admin', 'program_owner'].includes(user?.role)
  const [intern, setIntern]     = useState(null)
  const [loading, setLoading]   = useState(true)
  const [updating, setUpdating] = useState(null)
  const [stepError, setStepError] = useState('')
  const [escalating, setEscalating] = useState(false)
  const [escalateMsg, setEscalateMsg] = useState('')
  const [escalateErr, setEscalateErr] = useState('')

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get(`/interns/${id}`)
      setIntern(data.data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function advance(step) {
    setUpdating(step.key)
    setStepError('')
    try {
      await api.patch(`/interns/${id}/onboarding`, { step: step.key, value: step.advanceValue })
      await load()
    } catch (e) {
      setStepError(e.response?.data?.detail ?? `Failed to update ${step.label}`)
      setTimeout(() => setStepError(''), 8000)
    } finally {
      setUpdating(null)
    }
  }

  async function issueNDA() {
    try {
      await api.post(`/nda/${id}/issue`)
      await load()
    } catch (e) {
      console.error(e)
    }
  }

  async function sendNdaReminder() {
    setEscalating(true)
    setEscalateMsg('')
    setEscalateErr('')
    try {
      // Directly fire NDA reminder event
      const { data } = await api.post(`/interns/${id}/escalate`)
      setEscalateMsg(data.message)
      setTimeout(() => setEscalateMsg(''), 6000)
    } catch (e) {
      setEscalateErr(e.response?.data?.detail ?? 'Failed to send reminder')
      setTimeout(() => setEscalateErr(''), 6000)
    } finally {
      setEscalating(false)
    }
  }

  async function escalate() {
    setEscalating(true)
    setEscalateMsg('')
    setEscalateErr('')
    try {
      const { data } = await api.post(`/interns/${id}/escalate`)
      setEscalateMsg(data.message)
      setTimeout(() => setEscalateMsg(''), 6000)
    } catch (e) {
      setEscalateErr(e.response?.data?.detail ?? 'Failed to send escalation')
      setTimeout(() => setEscalateErr(''), 6000)
    } finally {
      setEscalating(false)
    }
  }

  async function requestCert() {
    await api.post(`/interns/${id}/certificate`)
    await load()
  }

  async function issueCert() {
    await api.post(`/interns/${id}/issue-certificate`)
    await load()
  }

  useEffect(() => { load() }, [id])

  if (loading) {
    return <div className="flex items-center justify-center h-full min-h-[60vh]"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
  }

  if (!intern) {
    return <div className="p-8 text-slate-500">Intern not found</div>
  }

  const completedSteps = ONBOARDING_STEPS.filter(s => isDone(intern, s)).length

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <button onClick={() => navigate('/interns')} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1 mb-6">
        <ChevronLeft className="w-4 h-4" /> Back to Interns
      </button>

      {/* Profile Header */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-6 mb-6">
        <div className="flex items-start gap-5">
          <div className="w-16 h-16 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-2xl font-bold flex-shrink-0">
            {intern.candidate_name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-xl font-bold text-slate-800">{intern.candidate_name}</h1>
                <p className="text-slate-500 text-sm">{intern.candidate_email} · {intern.candidate_phone}</p>
                <p className="text-slate-400 text-xs mt-1">{intern.candidate_college}</p>
              </div>
              <StatusBadge status={intern.status} />
            </div>
            <div className="flex flex-wrap gap-4 mt-4 text-sm text-slate-600">
              <span><span className="text-slate-400 text-xs">Project</span><br /><strong>{intern.project_title}</strong></span>
              <span><span className="text-slate-400 text-xs">Department</span><br /><strong>{intern.department}</strong></span>
              <span><span className="text-slate-400 text-xs">Mentor</span><br /><strong>{intern.mentor_name}</strong></span>
              <span><span className="text-slate-400 text-xs">Period</span><br /><strong>{intern.start_date} → {intern.end_date}</strong></span>
              {intern.non_worker_id && <span><span className="text-slate-400 text-xs">Non-Worker ID</span><br /><strong>{intern.non_worker_id}</strong></span>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Onboarding checklist */}
        <div className="col-span-2 bg-white border border-slate-100 shadow-sm rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-slate-800">Onboarding Checklist</h2>
            <span className="text-sm text-slate-500">{completedSteps}/5 completed</span>
          </div>
          {stepError && (
            <div className="flex items-center gap-2 px-3 py-2 mb-4 text-xs bg-red-50 border border-red-100 rounded-xl text-red-600">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> {stepError}
            </div>
          )}

          {/* Progress bar */}
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-6">
            <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${(completedSteps / 5) * 100}%` }} />
          </div>

          <div className="space-y-3">
            {ONBOARDING_STEPS.map((step, i) => {
              const done = isDone(intern, step)
              const isUpdating = updating === step.key
              const prev = i === 0 ? true : isDone(intern, ONBOARDING_STEPS[i - 1])
              return (
                <div key={step.key} className={`flex items-start gap-4 p-4 rounded-xl border transition-colors ${done ? 'border-emerald-100 bg-emerald-50' : prev ? 'border-slate-200' : 'border-slate-100 opacity-60'}`}>
                  <div className="flex-shrink-0 mt-0.5">
                    {done
                      ? <CheckCircle className="w-5 h-5 text-emerald-500" />
                      : <Circle className="w-5 h-5 text-slate-300" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${done ? 'text-emerald-700' : 'text-slate-700'}`}>{step.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{step.desc}</p>
                  </div>
                  {!done && prev && (
                    <button
                      onClick={() => advance(step)}
                      disabled={!!updating}
                      className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium disabled:opacity-50"
                    >
                      {isUpdating ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                      Mark Done
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Quick status */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <h3 className="font-semibold text-slate-700 text-sm mb-4">Quick Status</h3>
            <div className="space-y-3 text-xs">
              {[
                { label: 'Joining Form', value: intern.joining_form_status },
                { label: 'NDA', value: intern.nda_status },
                { label: 'AD Account', value: intern.ad_status },
                { label: 'Site Access', value: intern.site_access_granted ? 'granted' : 'pending' },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between">
                  <span className="text-slate-500">{row.label}</span>
                  <StatusBadge status={row.value} />
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <h3 className="font-semibold text-slate-700 text-sm mb-4">Actions</h3>

            {/* Escalation feedback */}
            {escalateMsg && (
              <div className="flex items-center gap-2 px-3 py-2 mb-2 text-xs bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700">
                <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" /> {escalateMsg}
              </div>
            )}
            {escalateErr && (
              <div className="flex items-center gap-2 px-3 py-2 mb-2 text-xs bg-red-50 border border-red-100 rounded-lg text-red-600">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> {escalateErr}
              </div>
            )}

            <div className="space-y-2">

              {/* Draft email shortcut */}
              <Link
                to={`/email?intern=${intern.id}&name=${encodeURIComponent(intern.candidate_name)}&email=${intern.candidate_email}&mentor=${encodeURIComponent(intern.mentor_name)}&dept=${intern.department}`}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Mail className="w-4 h-4 text-indigo-500" /> Draft Email
              </Link>

              {/* ── NDA section — HR / admin / program_owner only ── */}
              {canManageNDA && (!intern.nda_status || intern.nda_status === 'not_sent') && (
                <button
                  onClick={issueNDA}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-indigo-200 bg-indigo-50 rounded-lg text-indigo-700 hover:bg-indigo-100 transition-colors"
                >
                  <Shield className="w-4 h-4" /> Issue NDA
                </button>
              )}
              {canManageNDA && intern.nda_status === 'sent' && (
                <>
                  <div className="flex items-center gap-2 px-3 py-2 text-xs bg-amber-50 border border-amber-200 rounded-lg text-amber-700">
                    <Shield className="w-3.5 h-3.5 flex-shrink-0" /> NDA sent — awaiting candidate signature
                  </div>
                  <Link
                    to={`/sign-nda/${intern.id}`}
                    target="_blank"
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 text-indigo-500" /> Preview Signing Page
                  </Link>
                  <button
                    onClick={sendNdaReminder}
                    disabled={escalating}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-amber-200 bg-amber-50 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors disabled:opacity-50"
                  >
                    {escalating ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellRing className="w-4 h-4" />}
                    Resend NDA Reminder
                  </button>
                </>
              )}
              {canManageNDA && intern.nda_status === 'signed' && (
                <>
                  <div className="flex items-center gap-2 px-3 py-2 text-xs bg-emerald-50 rounded-lg text-emerald-700">
                    <CheckCircle className="w-3.5 h-3.5" /> NDA signed by candidate
                  </div>
                  <button
                    onClick={() => downloadFile(`/nda/${intern.id}/download`, `NDA_${intern.candidate_name}.pdf`)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <FileText className="w-4 h-4 text-indigo-500" /> Download Signed NDA
                  </button>
                </>
              )}
              {/* Show NDA status to mentor (read-only) */}
              {!canManageNDA && (
                <div className="flex items-center justify-between px-3 py-2 text-xs bg-slate-50 rounded-lg">
                  <span className="text-slate-500">NDA</span>
                  <StatusBadge status={intern.nda_status ?? 'not_sent'} />
                </div>
              )}

              {/* ── Escalation — HR / program_owner only ── */}
              {canEscalate && intern.onboarding_status && !['ready', 'complete'].includes(intern.onboarding_status) && intern.status !== 'completed' && (
                <button
                  onClick={escalate}
                  disabled={escalating}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-orange-200 bg-orange-50 rounded-lg text-orange-700 hover:bg-orange-100 transition-colors disabled:opacity-50"
                >
                  {escalating ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellRing className="w-4 h-4" />}
                  Escalate / Send Reminder
                </button>
              )}

              {/* ── Certificate section ── */}
              {intern.status === 'completed' && !intern.certificate_issued && (
                <button
                  onClick={issueCert}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm bg-amber-50 border border-amber-200 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors"
                >
                  <Award className="w-4 h-4" /> Issue Certificate
                </button>
              )}
              {intern.certificate_issued && (
                <>
                  <div className="flex items-center gap-2 px-3 py-2 text-xs bg-emerald-50 rounded-lg text-emerald-700">
                    <CheckCircle className="w-3.5 h-3.5" /> Certificate issued
                  </div>
                  <Link
                    to={`/certificate/${intern.id}`}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 text-indigo-500" /> View Certificate
                  </Link>
                  <button
                    onClick={() => downloadFile(`/interns/${intern.id}/certificate/download`, `Certificate_${intern.candidate_name}.pdf`)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <Award className="w-4 h-4 text-amber-500" /> Download Certificate PDF
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Timeline */}
          {intern.timeline?.length > 0 && (
            <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
              <h3 className="font-semibold text-slate-700 text-sm mb-4">Activity Timeline</h3>
              <div className="space-y-3">
                {intern.timeline.map((t, i) => (
                  <div key={i} className="flex gap-2.5 text-xs">
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />
                    <div>
                      <p className="text-slate-700 font-medium capitalize">{t.action.replace(/_/g, ' ')}</p>
                      <p className="text-slate-400">{t.at ? new Date(t.at).toLocaleString() : ''}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

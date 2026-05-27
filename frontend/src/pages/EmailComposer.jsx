import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Sparkles, Copy, Check, Loader2, Mail, ChevronDown, Search, CheckCircle, AlertTriangle, Edit3 } from 'lucide-react'
import api from '../api/client'

const EMAIL_LABELS = {
  congratulations:       '🎉 Congratulations (Referral Approved)',
  start_confirmation:    '📅 Start Date Confirmation',
  delay_notification:    '⏳ Delay Notification',
  nda_reminder:          '📋 NDA Signature Reminder',
  joining_form_reminder: '📝 Joining Form Reminder',
  site_access_alert:     '🏢 Site Access Alert',
  mutual_connect:        '🤝 Mutual Connect Prompt',
  closure_reminder:      '🏁 Closure Reminder',
  extension_notification:'📆 Extension Notification',
  certificate_ready:     '🎓 Certificate Ready',
  id_creation_alert:     '🪪 Non-Worker ID Creation Request',
  ad_credentials:        '💻 AD Credentials Delivery',
  welcome:               '👋 Welcome Email (Day 1)',
  rejection:             '🚫 Rejection Email',
}

function InternCard({ intern, onClear }) {
  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-4">
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-indigo-600 flex-shrink-0" />
          <p className="text-sm font-semibold text-indigo-800">{intern.candidate_name}</p>
        </div>
        <button onClick={onClear} className="text-xs text-indigo-400 hover:text-indigo-600">Change</button>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-indigo-700">
        <span>📧 {intern.candidate_email}</span>
        <span>🏢 {intern.department}</span>
        <span>👤 Mentor: {intern.mentor_name}</span>
        <span>🗂 {intern.project_title}</span>
        <span>📅 {intern.start_date} → {intern.actual_end ?? intern.end_date}</span>
        {intern.non_worker_id && <span>🪪 {intern.non_worker_id}</span>}
      </div>
    </div>
  )
}

export default function EmailComposer() {
  const [params] = useSearchParams()

  // Lookup state
  const [lookupEmail, setLookupEmail]   = useState(params.get('email') ?? '')
  const [lookingUp, setLookingUp]       = useState(false)
  const [lookupError, setLookupError]   = useState('')
  const [foundIntern, setFoundIntern]   = useState(null)
  const [showManual, setShowManual]     = useState(false)

  // Context (auto-filled or manual)
  const [context, setContext] = useState({
    intern_name:   params.get('name')   ?? '',
    intern_email:  params.get('email')  ?? '',
    mentor_name:   params.get('mentor') ?? '',
    department:    params.get('dept')   ?? '',
    project_title: '',
    start_date:    '',
    end_date:      '',
    non_worker_id: '',
  })

  // Email generation state
  const [emailType, setEmailType] = useState('congratulations')
  const [draft, setDraft]         = useState(null)
  const [loading, setLoading]     = useState(false)
  const [copied, setCopied]       = useState(false)
  const [error, setError]         = useState('')

  function setCtx(k, v) { setContext(p => ({ ...p, [k]: v })) }

  async function lookupIntern() {
    const email = lookupEmail.trim()
    if (!email) return
    setLookingUp(true)
    setLookupError('')
    setFoundIntern(null)
    setDraft(null)
    try {
      const { data } = await api.get('/interns/')
      const found = data.data.find(i =>
        i.candidate_email?.toLowerCase() === email.toLowerCase()
      )
      if (found) {
        setFoundIntern(found)
        setContext({
          intern_name:   found.candidate_name  ?? '',
          intern_email:  found.candidate_email ?? '',
          mentor_name:   found.mentor_name     ?? '',
          department:    found.department      ?? '',
          project_title: found.project_title   ?? '',
          start_date:    found.start_date      ?? '',
          end_date:      found.actual_end ?? found.end_date ?? '',
          non_worker_id: found.non_worker_id   ?? '',
        })
      } else {
        setLookupError(`No intern found with email "${email}". Enter details manually below.`)
        setShowManual(true)
      }
    } catch {
      setLookupError('Failed to look up intern. Enter details manually.')
      setShowManual(true)
    } finally {
      setLookingUp(false)
    }
  }

  function clearIntern() {
    setFoundIntern(null)
    setContext({ intern_name:'', intern_email: lookupEmail, mentor_name:'', department:'', project_title:'', start_date:'', end_date:'', non_worker_id:'' })
    setDraft(null)
  }

  async function generate() {
    setLoading(true)
    setError('')
    setDraft(null)
    try {
      const { data } = await api.post('/email/draft', { email_type: emailType, ...context })
      setDraft(data.data)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to generate email')
    } finally {
      setLoading(false)
    }
  }

  async function copyToClipboard() {
    if (!draft) return
    await navigator.clipboard.writeText(`Subject: ${draft.subject}\nTo: ${draft.to}\n\n${draft.body}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const canGenerate = context.intern_name && context.intern_email

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Mail className="w-6 h-6 text-indigo-600" /> AI Email Composer
        </h1>
        <p className="text-slate-500 text-sm mt-1">Type the intern's email — all details are fetched automatically. Powered by Groq LLaMA.</p>
      </div>

      <div className="grid grid-cols-5 gap-6">
        {/* ── Left: controls ── */}
        <div className="col-span-2 space-y-4">

          {/* Email type */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">Email Type</label>
            <div className="relative">
              <select
                value={emailType}
                onChange={e => setEmailType(e.target.value)}
                className="w-full px-3.5 py-2.5 pr-8 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white appearance-none"
              >
                {Object.entries(EMAIL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Intern lookup */}
          <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">
              Intern Email
            </label>

            {!foundIntern ? (
              <>
                <div className="flex gap-2">
                  <input
                    value={lookupEmail}
                    onChange={e => setLookupEmail(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && lookupIntern()}
                    placeholder="rahul@example.com"
                    className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    onClick={lookupIntern}
                    disabled={lookingUp || !lookupEmail.trim()}
                    className="flex items-center gap-1.5 px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg disabled:opacity-50 flex-shrink-0"
                  >
                    {lookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  </button>
                </div>

                {lookupError && (
                  <p className="mt-2 text-xs text-amber-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> {lookupError}
                  </p>
                )}
              </>
            ) : (
              <InternCard intern={foundIntern} onClear={clearIntern} />
            )}

            {/* Manual override toggle */}
            <button
              onClick={() => setShowManual(v => !v)}
              className="mt-3 flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600"
            >
              <Edit3 className="w-3 h-3" />
              {showManual ? 'Hide manual fields' : 'Edit / enter manually'}
            </button>

            {showManual && (
              <div className="mt-3 space-y-3">
                {[
                  { label: 'Intern Name',    key: 'intern_name',   placeholder: 'Rahul Menon' },
                  { label: 'Intern Email',   key: 'intern_email',  placeholder: 'rahul@example.com' },
                  { label: 'Mentor Name',    key: 'mentor_name',   placeholder: 'Vikram Nair' },
                  { label: 'Department',     key: 'department',    placeholder: 'Engineering' },
                  { label: 'Project Title',  key: 'project_title', placeholder: 'API Gateway Optimization' },
                  { label: 'Non-Worker ID',  key: 'non_worker_id', placeholder: 'NW-00042' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs text-slate-400 mb-1">{f.label}</label>
                    <input
                      value={context[f.key]}
                      onChange={e => setCtx(f.key, e.target.value)}
                      placeholder={f.placeholder}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Start Date</label>
                    <input type="date" value={context.start_date} onChange={e => setCtx('start_date', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">End Date</label>
                    <input type="date" value={context.end_date} onChange={e => setCtx('end_date', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={generate}
            disabled={loading || !canGenerate}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? 'AI is drafting…' : 'Generate Email'}
          </button>

          {!canGenerate && !loading && (
            <p className="text-xs text-center text-slate-400">Look up an intern first to enable generation</p>
          )}

          {error && <p className="text-sm text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
        </div>

        {/* ── Right: preview ── */}
        <div className="col-span-3">
          {!draft && !loading && (
            <div className="bg-white border border-slate-100 shadow-sm rounded-xl h-full flex items-center justify-center text-slate-400 min-h-[500px]">
              <div className="text-center px-8">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-8 h-8 text-indigo-300" />
                </div>
                <p className="font-medium text-slate-500">1. Enter the intern's email and press Search</p>
                <p className="text-sm text-slate-400 mt-1">2. Pick an email type</p>
                <p className="text-sm text-slate-400">3. Click Generate — AI does the rest</p>
              </div>
            </div>
          )}

          {loading && (
            <div className="bg-white border border-slate-100 shadow-sm rounded-xl h-full flex items-center justify-center min-h-[500px]">
              <div className="text-center">
                <Loader2 className="w-10 h-10 animate-spin text-indigo-400 mx-auto mb-4" />
                <p className="text-slate-500 font-medium">AI is composing your email…</p>
                <p className="text-sm text-slate-400 mt-1">Powered by Groq LLaMA 3.3 70B</p>
              </div>
            </div>
          )}

          {draft && (
            <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
              <div className="border-b border-slate-100 p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> AI Generated
                  </span>
                  <button
                    onClick={copyToClipboard}
                    className="flex items-center gap-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied!' : 'Copy All'}
                  </button>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex gap-2">
                    <span className="text-slate-400 w-16 flex-shrink-0">To:</span>
                    <span className="text-slate-700">{draft.to || context.intern_email}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-slate-400 w-16 flex-shrink-0">Subject:</span>
                    <span className="text-slate-800 font-medium">{draft.subject}</span>
                  </div>
                </div>
              </div>
              <div className="p-5">
                <div className="font-mono text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-xl p-5 max-h-[500px] overflow-y-auto">
                  {draft.body}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

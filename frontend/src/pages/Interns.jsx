import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Search, Loader2, GraduationCap, Upload, X, CheckCircle, AlertTriangle, FileSpreadsheet } from 'lucide-react'
import api from '../api/client'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'

const TABS = [
  { label: 'All',        value: '' },
  { label: 'Onboarding', value: 'onboarding' },
  { label: 'Active',     value: 'active' },
  { label: 'Completed',  value: 'completed' },
]

function OnboardingProgress({ intern }) {
  const steps = [
    { label: 'Joining Form', done: intern.joining_form_status === 'submitted' },
    { label: 'NDA',          done: intern.nda_status === 'signed' },
    { label: 'ID Created',   done: !!intern.non_worker_id },
    { label: 'Site Access',  done: intern.site_access_granted },
  ]
  const completed = steps.filter(s => s.done).length
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs text-slate-500">{completed}/4 steps</span>
        <span className="text-xs text-slate-500">{Math.round(completed / 4 * 100)}%</span>
      </div>
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${(completed / 4) * 100}%` }} />
      </div>
      <div className="flex gap-1 mt-1.5">
        {steps.map((s, i) => (
          <div key={i} className={`h-1 flex-1 rounded-full ${s.done ? 'bg-indigo-400' : 'bg-slate-200'}`} title={s.label} />
        ))}
      </div>
    </div>
  )
}

// ── Import Modal ─────────────────────────────────────────
function ImportModal({ onClose, onDone }) {
  const fileRef   = useRef(null)
  const [file, setFile]         = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [result, setResult]     = useState(null)
  const [error, setError]       = useState('')

  function handleFile(f) {
    if (!f) return
    const ok = f.name.endsWith('.xlsx') || f.name.endsWith('.csv')
    if (!ok) { setError('Only .xlsx and .csv files are supported'); return }
    setFile(f)
    setError('')
    setResult(null)
  }

  async function doImport() {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post('/interns/import', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setResult(data.summary)
      onDone()
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Import failed. Please check the file format.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Import Interns</h2>
              <p className="text-xs text-slate-500">Excel (.xlsx) or CSV</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Column guide */}
          <div className="bg-slate-50 rounded-xl px-4 py-3 text-xs text-slate-600">
            <p className="font-medium text-slate-700 mb-1.5">Expected columns (any order, case-insensitive):</p>
            <p className="font-mono leading-relaxed text-slate-500">
              S.No · Name · Personal Email ID · College Name · Phone No ·
              Start Date · End Date · Extension (if any) · Mentor Name ·
              NW ID · Certificate Shared · Referrer Name
            </p>
          </div>

          {/* Drop zone */}
          {!result && (
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]) }}
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                dragOver ? 'border-indigo-400 bg-indigo-50' :
                file     ? 'border-emerald-400 bg-emerald-50' :
                           'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
              }`}
            >
              {file ? (
                <div className="flex flex-col items-center gap-2">
                  <FileSpreadsheet className="w-8 h-8 text-emerald-500" />
                  <p className="font-medium text-emerald-700">{file.name}</p>
                  <p className="text-xs text-emerald-600">{(file.size / 1024).toFixed(1)} KB — ready to import</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="w-8 h-8 text-slate-300" />
                  <p className="font-medium text-slate-600">Drop your Excel or CSV here</p>
                  <p className="text-xs text-slate-400">or click to browse</p>
                </div>
              )}
              <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={e => handleFile(e.target.files[0])} />
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                <CheckCircle className="w-5 h-5" /> Import Complete
              </div>
              <div className="grid grid-cols-3 gap-3 text-center mt-2">
                {[
                  { label: 'Created',  val: result.created,  color: 'text-indigo-700' },
                  { label: 'Updated',  val: result.updated,  color: 'text-amber-700' },
                  { label: 'Skipped',  val: result.skipped,  color: 'text-slate-500' },
                ].map(({ label, val, color }) => (
                  <div key={label} className="bg-white rounded-lg py-2">
                    <p className={`text-2xl font-bold ${color}`}>{val}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
              {result.errors?.length > 0 && (
                <div className="mt-2 text-xs text-amber-700 bg-amber-50 rounded-lg p-2 space-y-0.5">
                  {result.errors.map((e, i) => <p key={i}>{e}</p>)}
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-sm text-red-500 bg-red-50 px-4 py-2 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex gap-3 justify-end pt-2">
            <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
              {result ? 'Close' : 'Cancel'}
            </button>
            {!result && (
              <button
                onClick={doImport}
                disabled={!file || uploading}
                className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl disabled:opacity-50 transition-colors"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Importing…' : 'Import'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Interns() {
  const { user } = useAuth()
  const isMentor  = user?.role === 'mentor'
  const canImport = ['hr', 'admin', 'program_owner'].includes(user?.role)

  const [interns, setInterns]   = useState([])
  const [loading, setLoading]   = useState(true)
  const [tab, setTab]           = useState('')
  const [search, setSearch]     = useState('')
  const [showImport, setShowImport] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get('/interns/', { params: tab ? { status: tab } : {} })
      let list = data.data
      // Mentors only see their own interns
      if (isMentor) {
        list = list.filter(i =>
          i.mentor_email?.toLowerCase() === user?.email?.toLowerCase() ||
          i.mentor_name?.toLowerCase()  === user?.name?.toLowerCase()
        )
      }
      setInterns(list)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [tab])

  const filtered = interns.filter(i =>
    i.candidate_name?.toLowerCase().includes(search.toLowerCase()) ||
    i.department?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="p-8">
      {showImport && (
        <ImportModal onClose={() => setShowImport(false)} onDone={() => load()} />
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{isMentor ? 'My Interns' : 'Interns'}</h1>
          <p className="text-slate-500 text-sm mt-1">{interns.length} {isMentor ? 'assigned to you' : 'total'}</p>
        </div>
        <div className="flex items-center gap-3">
          {canImport && (
            <button
              onClick={() => setShowImport(true)}
              className="flex items-center gap-2 px-4 py-2.5 border border-slate-200 text-slate-600 text-sm rounded-lg hover:bg-slate-50 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" /> Import Excel / CSV
            </button>
          )}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search interns…"
              className="pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-lg w-fit">
        {TABS.map(t => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t.value ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <GraduationCap className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No interns found in this category</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(intern => (
            <Link key={intern.id} to={`/interns/${intern.id}`} className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all group">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold flex-shrink-0">
                    {intern.candidate_name?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 group-hover:text-indigo-700 transition-colors">{intern.candidate_name}</p>
                    <p className="text-xs text-slate-400">{intern.department}</p>
                  </div>
                </div>
                <StatusBadge status={intern.status} />
              </div>

              <p className="text-xs text-slate-600 font-medium mb-1">{intern.project_title}</p>
              <p className="text-xs text-slate-400 mb-4">Mentor: {intern.mentor_name}</p>

              {intern.status === 'onboarding' && <OnboardingProgress intern={intern} />}

              {intern.status === 'active' && (
                <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2">
                  <span>ID: {intern.non_worker_id ?? '—'}</span>
                  <span>{intern.start_date} → {intern.end_date}</span>
                </div>
              )}

              {intern.status === 'completed' && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 bg-emerald-50 rounded-lg px-3 py-2">
                  <span>✓ Completed · Cert {intern.certificate_issued ? 'Issued' : 'Pending'}</span>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

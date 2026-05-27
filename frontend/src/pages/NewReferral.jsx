import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, Sparkles, Loader2, CheckCircle, ChevronLeft, ChevronRight, AlertTriangle, Users, Search } from 'lucide-react'
import api from '../api/client'

const STEPS = ['Resume Upload', 'Candidate Details', 'Internship Details', 'Confirmations']

function Field({ label, error, children, required }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  )
}

function Input({ className = '', ...props }) {
  return (
    <input
      className={`w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${className}`}
      {...props}
    />
  )
}

function Textarea({ className = '', ...props }) {
  return (
    <textarea
      rows={3}
      className={`w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none ${className}`}
      {...props}
    />
  )
}

// ── Mentor picker ────────────────────────────────────────
function MentorPicker({ selected, onSelect }) {
  const [mentors, setMentors]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')

  useEffect(() => {
    api.get('/users/mentors')
      .then(r => setMentors(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtered = mentors.filter(m =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.department.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      <div className="relative mb-2">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search mentors by name or department…"
          className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-4">No mentors found</p>
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {filtered.map(m => {
            const isSelected = selected?.email === m.email
            const full = m.at_capacity

            return (
              <button
                key={m.id}
                type="button"
                disabled={full}
                onClick={() => onSelect(m)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all
                  ${isSelected
                    ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200'
                    : full
                      ? 'border-slate-100 bg-slate-50 opacity-50 cursor-not-allowed'
                      : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50 cursor-pointer'
                  }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                    isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {m.name[0]}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{m.name}</p>
                    <p className="text-xs text-slate-400">{m.department}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="flex gap-0.5">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className={`w-2 h-2 rounded-full ${
                        i < m.active_interns ? 'bg-indigo-500' : 'bg-slate-200'
                      }`} />
                    ))}
                  </div>
                  <span className={`text-xs font-medium ${full ? 'text-red-500' : 'text-slate-500'}`}>
                    {m.active_interns}/3 {full ? '· Full' : ''}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function NewReferral() {
  const navigate = useNavigate()
  const [step, setStep]             = useState(0)
  const [parsing, setParsing]       = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [aiData, setAiData]         = useState(null)
  const [dragOver, setDragOver]     = useState(false)
  const [error, setError]           = useState('')
  const [success, setSuccess]       = useState(false)
  const [selectedMentor, setSelectedMentor] = useState(null)

  const [form, setForm] = useState({
    candidate_name:      '',
    candidate_email:     '',
    candidate_phone:     '',
    candidate_college:   '',
    candidate_degree:    '',
    mentor_name:         '',
    mentor_email:        '',
    mentor_department:   '',
    department:          '',
    project_title:       '',
    project_description: '',
    internship_location: 'Office - On-site',
    start_date:          '',
    end_date:            '',
    duration_months:     3,
    relationship_declaration: 'none',
    unpaid_consent:      false,
    in_person_confirmed: false,
  })

  function set(k, v) { setForm(p => ({ ...p, [k]: v })) }

  /** Auto-calculate end date whenever start date or duration changes */
  function calcEndDate(startVal, durationVal) {
    if (!startVal || !durationVal) return ''
    const d = new Date(startVal)
    d.setMonth(d.getMonth() + parseInt(durationVal, 10))
    return d.toISOString().split('T')[0]
  }

  function handleStartDateChange(val) {
    const end = calcEndDate(val, form.duration_months)
    setForm(p => ({ ...p, start_date: val, end_date: end }))
  }

  function handleDurationChange(val) {
    const end = calcEndDate(form.start_date, val)
    setForm(p => ({ ...p, duration_months: val, end_date: end }))
  }

  function handleMentorSelect(mentor) {
    setSelectedMentor(mentor)
    setForm(p => ({
      ...p,
      mentor_name:       mentor.name,
      mentor_email:      mentor.email,
      mentor_department: mentor.department,
      department:        p.department || mentor.department,
    }))
  }

  async function handleFileUpload(file) {
    if (!file) return
    setParsing(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post('/referrals/parse-resume', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      const parsed = data.data
      setAiData(parsed)
      setForm(p => ({
        ...p,
        candidate_name:    parsed.personal?.name    ?? p.candidate_name,
        candidate_email:   parsed.personal?.email   ?? p.candidate_email,
        candidate_phone:   parsed.personal?.phone   ?? p.candidate_phone,
        candidate_college: parsed.education?.[0]?.institution ?? p.candidate_college,
        candidate_degree:  parsed.education?.[0]?.degree      ?? p.candidate_degree,
      }))
      setStep(1)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to parse resume')
    } finally {
      setParsing(false)
    }
  }

  function validateStep2() {
    if (!selectedMentor) {
      setError('Please select a mentor from the list')
      return false
    }
    if (selectedMentor.at_capacity) {
      setError(`${selectedMentor.name} is at full capacity (3/3 interns). Please choose another mentor.`)
      return false
    }
    if (!form.project_title.trim()) {
      setError('Project title is required')
      return false
    }
    setError('')
    return true
  }

  async function handleSubmit() {
    setSubmitting(true)
    setError('')
    try {
      await api.post('/referrals/', {
        ...form,
        start_date:      form.start_date || null,
        end_date:        form.end_date   || null,
        duration_months: Number(form.duration_months),
        parsed_resume:   aiData,
      })
      setSuccess(true)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Failed to submit referral')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-emerald-500" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Referral Submitted!</h2>
          <p className="text-slate-500 text-sm mb-1">The referral has been received.</p>
          <p className="text-slate-400 text-xs mb-6">
            The assigned mentor <strong>{form.mentor_name}</strong> will review and run the AI analysis next.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => navigate('/referrals')} className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
              View All Referrals
            </button>
            <button onClick={() => { setSuccess(false); setStep(0); setAiData(null); setSelectedMentor(null) }}
              className="px-5 py-2.5 border border-slate-200 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-50">
              Submit Another
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="mb-8">
        <button onClick={() => navigate('/referrals')} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1 mb-3">
          <ChevronLeft className="w-4 h-4" /> Back to Referrals
        </button>
        <h1 className="text-2xl font-bold text-slate-800">New Referral</h1>
        <p className="text-slate-500 text-sm mt-1">Upload a resume to auto-fill candidate details with AI</p>
      </div>

      {/* Progress */}
      <div className="flex items-center gap-0 mb-8">
        {STEPS.map((s, i) => (
          <div key={i} className="flex items-center flex-1 last:flex-none">
            <div className={`flex items-center gap-2 text-sm font-medium transition-colors ${i <= step ? 'text-indigo-600' : 'text-slate-400'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-colors ${
                i < step ? 'bg-indigo-600 text-white' : i === step ? 'bg-indigo-600 text-white ring-4 ring-indigo-100' : 'bg-slate-200 text-slate-500'
              }`}>
                {i < step ? '✓' : i + 1}
              </div>
              <span className="hidden sm:block whitespace-nowrap">{s}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-3 rounded-full transition-colors ${i < step ? 'bg-indigo-500' : 'bg-slate-200'}`} />
            )}
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-7">

        {/* ── Step 0: Resume Upload ── */}
        {step === 0 && (
          <div>
            <h2 className="font-semibold text-slate-800 mb-1">Upload Candidate Resume</h2>
            <p className="text-slate-500 text-sm mb-6">AI will extract candidate information and pre-fill the form</p>
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); handleFileUpload(e.dataTransfer.files[0]) }}
              className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${
                dragOver ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
              }`}
              onClick={() => document.getElementById('resume-file').click()}
            >
              {parsing ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-indigo-500 animate-pulse" />
                  </div>
                  <p className="font-medium text-slate-700">AI is parsing the resume…</p>
                  <p className="text-sm text-slate-400">Extracting name, email, education, skills</p>
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
                    <Upload className="w-6 h-6 text-slate-400" />
                  </div>
                  <p className="font-medium text-slate-700">Drop resume here or click to browse</p>
                  <p className="text-sm text-slate-400">Supports PDF and DOCX</p>
                </div>
              )}
              <input id="resume-file" type="file" accept=".pdf,.docx" className="hidden" onChange={e => handleFileUpload(e.target.files[0])} />
            </div>
            {error && <p className="mt-3 text-sm text-red-500 flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> {error}</p>}
            <div className="flex justify-end mt-6">
              <button onClick={() => setStep(1)} className="text-sm text-slate-500 hover:text-slate-700 underline">
                Skip — fill manually
              </button>
            </div>
          </div>
        )}

        {/* ── Step 1: Candidate Details ── */}
        {step === 1 && (
          <div>
            <div className="flex items-center gap-2 mb-5">
              <h2 className="font-semibold text-slate-800">Candidate Details</h2>
              {aiData && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-xs font-medium">
                  <Sparkles className="w-3 h-3" /> AI Pre-filled
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Full Name" required>
                <Input value={form.candidate_name} onChange={e => set('candidate_name', e.target.value)} placeholder="John Doe" />
              </Field>
              <Field label="Email" required>
                <Input type="email" value={form.candidate_email} onChange={e => set('candidate_email', e.target.value)} placeholder="john@example.com" />
              </Field>
              <Field label="Phone">
                <Input value={form.candidate_phone} onChange={e => set('candidate_phone', e.target.value)} placeholder="+91 9876543210" />
              </Field>
              <Field label="College / University">
                <Input value={form.candidate_college} onChange={e => set('candidate_college', e.target.value)} placeholder="IIT Bombay" />
              </Field>
              <div className="col-span-2">
                <Field label="Degree / Program">
                  <Input value={form.candidate_degree} onChange={e => set('candidate_degree', e.target.value)} placeholder="B.Tech Computer Science" />
                </Field>
              </div>
            </div>
            {aiData?.skills?.length > 0 && (
              <div className="mt-4 p-4 bg-indigo-50 rounded-xl">
                <p className="text-xs font-medium text-indigo-700 mb-2 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> AI Detected Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {aiData.skills.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-white text-indigo-700 rounded-full text-xs border border-indigo-100">{s}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Step 2: Internship Details ── */}
        {step === 2 && (
          <div>
            <h2 className="font-semibold text-slate-800 mb-5">Internship Details</h2>
            <div className="space-y-5">

              {/* Mentor picker */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Select Mentor <span className="text-red-500">*</span>
                </label>
                <div className="p-1 border border-slate-200 rounded-xl bg-slate-50/50">
                  <div className="flex items-center gap-2 text-xs text-slate-500 px-3 py-2 mb-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>Each mentor can have a maximum of 3 active interns at a time</span>
                  </div>
                  <div className="px-2 pb-2">
                    <MentorPicker selected={selectedMentor} onSelect={handleMentorSelect} />
                  </div>
                </div>
                {selectedMentor && (
                  <p className="text-xs text-emerald-600 mt-1.5 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Selected: <strong>{selectedMentor.name}</strong> ({selectedMentor.department}) — {selectedMentor.active_interns}/3 interns
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Department">
                  <Input value={form.department} onChange={e => set('department', e.target.value)} placeholder="Engineering" />
                </Field>
                <Field label="Duration (months)">
                  <select value={form.duration_months} onChange={e => handleDurationChange(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                    {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n} month{n > 1 ? 's' : ''}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Project Title" required>
                <Input value={form.project_title} onChange={e => set('project_title', e.target.value)} placeholder="API Gateway Optimization" />
              </Field>
              <Field label="Project Description">
                <Textarea value={form.project_description} onChange={e => set('project_description', e.target.value)} placeholder="Brief overview of the project and what the intern will work on…" />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Start Date" required>
                  <Input type="date" value={form.start_date} onChange={e => handleStartDateChange(e.target.value)} />
                </Field>
                <Field label={`End Date ${form.end_date ? '(auto-calculated)' : ''}`}>
                  <div className="relative">
                    <Input
                      type="date"
                      value={form.end_date}
                      readOnly
                      className="bg-slate-50 cursor-not-allowed text-slate-500"
                      title="End date is automatically calculated from start date + duration"
                    />
                    {form.end_date && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-indigo-500 font-medium pointer-events-none">auto</span>
                    )}
                  </div>
                  {!form.start_date && (
                    <p className="text-xs text-slate-400 mt-1">Select a start date to auto-fill</p>
                  )}
                </Field>
              </div>
            </div>
            {error && <p className="mt-3 text-sm text-red-500 flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> {error}</p>}
          </div>
        )}

        {/* ── Step 3: Confirmations ── */}
        {step === 3 && (
          <div>
            <h2 className="font-semibold text-slate-800 mb-2">Confirmations & Declarations</h2>
            <p className="text-slate-500 text-sm mb-6">Please confirm the following before submitting</p>
            <div className="space-y-4">
              <label className="flex items-start gap-3 p-4 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                <input type="checkbox" checked={form.unpaid_consent} onChange={e => set('unpaid_consent', e.target.checked)}
                  className="mt-0.5 accent-indigo-600 w-4 h-4 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-700">Unpaid Internship Consent</p>
                  <p className="text-xs text-slate-500 mt-0.5">The candidate acknowledges and agrees this is an unpaid internship with no monetary compensation</p>
                </div>
              </label>
              <label className="flex items-start gap-3 p-4 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                <input type="checkbox" checked={form.in_person_confirmed} onChange={e => set('in_person_confirmed', e.target.checked)}
                  className="mt-0.5 accent-indigo-600 w-4 h-4 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-700">In-Person Readiness Confirmed</p>
                  <p className="text-xs text-slate-500 mt-0.5">The candidate is able and ready to work in person at the specified internship location</p>
                </div>
              </label>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Relationship Declaration</label>
                <select value={form.relationship_declaration} onChange={e => set('relationship_declaration', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                  <option value="none">No personal relationship</option>
                  <option value="colleague">Former colleague</option>
                  <option value="friend">Friend / Acquaintance</option>
                  <option value="relative">Relative</option>
                </select>
              </div>
            </div>
            {error && <p className="mt-4 text-sm text-red-500 flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> {error}</p>}
            {(!form.unpaid_consent || !form.in_person_confirmed) && (
              <p className="mt-4 text-xs text-amber-600 flex items-center gap-1 bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> Both confirmations are required to submit
              </p>
            )}
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-8 pt-6 border-t border-slate-100">
          <button onClick={() => { setStep(s => s - 1); setError('') }} disabled={step === 0}
            className="flex items-center gap-2 px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          {step < 3 ? (
            <button
              onClick={() => {
                if (step === 2 && !validateStep2()) return
                setError('')
                setStep(s => s + 1)
              }}
              className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={submitting || !form.unpaid_consent || !form.in_person_confirmed}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 disabled:cursor-not-allowed">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
              Submit Referral
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

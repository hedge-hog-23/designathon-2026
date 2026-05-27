const COLORS = {
  submitted:   'bg-blue-100 text-blue-700 ring-blue-200',
  ai_reviewed:      'bg-purple-100 text-purple-700 ring-purple-200',
  mentor_approved:  'bg-sky-100 text-sky-700 ring-sky-200',
  approved:         'bg-green-100 text-green-700 ring-green-200',
  rejected:    'bg-red-100 text-red-700 ring-red-200',
  onboarding:  'bg-amber-100 text-amber-700 ring-amber-200',
  active:      'bg-emerald-100 text-emerald-700 ring-emerald-200',
  extended:    'bg-teal-100 text-teal-700 ring-teal-200',
  completed:   'bg-slate-100 text-slate-600 ring-slate-200',
  // onboarding sub-statuses
  joining_form_pending: 'bg-orange-100 text-orange-700 ring-orange-200',
  nda_pending:          'bg-yellow-100 text-yellow-700 ring-yellow-200',
  id_pending:           'bg-pink-100 text-pink-700 ring-pink-200',
  ad_pending:           'bg-indigo-100 text-indigo-700 ring-indigo-200',
  access_pending:       'bg-cyan-100 text-cyan-700 ring-cyan-200',
  ready:                'bg-green-100 text-green-700 ring-green-200',
  // nda
  not_sent: 'bg-slate-100 text-slate-500 ring-slate-200',
  sent:     'bg-blue-100 text-blue-600 ring-blue-200',
  signed:   'bg-green-100 text-green-700 ring-green-200',
  // generic
  pending:   'bg-slate-100 text-slate-500 ring-slate-200',
  created:   'bg-green-100 text-green-700 ring-green-200',
  granted:   'bg-emerald-100 text-emerald-700 ring-emerald-200',
  deactivated: 'bg-red-100 text-red-600 ring-red-200',
}

export default function StatusBadge({ status, className = '' }) {
  const color = COLORS[status] ?? 'bg-slate-100 text-slate-500 ring-slate-200'
  const label = status?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) ?? '—'
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${color} ${className}`}>
      {label}
    </span>
  )
}

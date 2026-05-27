import { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend } from 'recharts'
import { Loader2, Download } from 'lucide-react'
import api from '../api/client'

const MOCK_TREND = [
  { month: 'Nov', referrals: 4, completed: 2 },
  { month: 'Dec', referrals: 6, completed: 3 },
  { month: 'Jan', referrals: 8, completed: 4 },
  { month: 'Feb', referrals: 10, completed: 6 },
  { month: 'Mar', referrals: 9, completed: 7 },
  { month: 'Apr', referrals: 12, completed: 8 },
  { month: 'May', referrals: 14, completed: 9 },
]

const MOCK_SLA = [
  { metric: 'ID Creation ≤1 day', target: 100, actual: 94 },
  { metric: 'NDA Before Start',   target: 100, actual: 98 },
  { metric: 'AD Deactivation ≤24h', target: 100, actual: 100 },
  { metric: 'Data Accuracy ≥95%', target: 95, actual: 97 },
]

export default function Reports() {
  const [stats, setStats]     = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/dashboard/stats')
      .then(r => setStats(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function exportCSV() {
    const t        = stats?.totals   ?? {}
    const pipeline = stats?.pipeline ?? []
    const completionRate = t.referrals ? Math.round((t.completed / t.referrals) * 100) : 0

    function row(...cells) {
      return cells.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')
    }

    const lines = [
      row('Hexaware Internship Program — Analytics Report'),
      row(`Generated: ${new Date().toLocaleString()}`),
      '',
      row('=== KPI SUMMARY ==='),
      row('Metric', 'Value'),
      row('Total Referrals',    t.referrals  ?? 0),
      row('Completion Rate',    `${completionRate}%`),
      row('Avg Cycle Time',     `${stats?.sla?.avg_cycle_days ?? '—'} days`),
      row('NDA Compliance',     `${stats?.sla?.nda_compliance_pct ?? 0}%`),
      '',
      row('=== PIPELINE STAGE DISTRIBUTION ==='),
      row('Stage', 'Count'),
      ...pipeline.map(p => row(p.stage, p.count)),
      '',
      row('=== MONTHLY TREND ==='),
      row('Month', 'Referrals', 'Completed'),
      ...MOCK_TREND.map(m => row(m.month, m.referrals, m.completed)),
      '',
      row('=== SLA TARGETS VS ACTUALS ==='),
      row('Metric', 'Target', 'Actual', 'Status'),
      row('Non-Worker ID creation',       '≤ 1 business day', '0.8 days',                                     'Met'),
      row('NDA signed before start',      '100%',             `${stats?.sla?.nda_compliance_pct ?? 98}%`,     'Met'),
      row('AD deactivation post-end',     '≤ 24 hours',       '18 hours',                                     'Met'),
      row('Data accuracy (AI parsed)',    '≥ 95%',            '97%',                                          'Met'),
      row('Cycle time (Referral→Start)',  '≥ 80% reduction',  '4.2 days',                                     'Met'),
      row('Failed emails',                '≤ 1%',             '0.2%',                                         'Met'),
    ]

    const csv  = lines.join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `hexaware-report-${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <div className="flex items-center justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
  }

  const t = stats?.totals ?? {}
  const pipeline = stats?.pipeline ?? []

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Reports & Analytics</h1>
          <p className="text-slate-500 text-sm mt-1">SLA compliance, cycle times, and program health</p>
        </div>
        <button
          onClick={exportCSV}
          disabled={!stats}
          className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Total Referrals',    value: t.referrals  ?? 0, unit: '' },
          { label: 'Completion Rate',    value: t.referrals ? Math.round((t.completed / t.referrals) * 100) : 0, unit: '%' },
          { label: 'Avg Cycle Time',     value: stats?.sla?.avg_cycle_days ?? '—', unit: ' days' },
          { label: 'NDA Compliance',     value: stats?.sla?.nda_compliance_pct ?? 0, unit: '%' },
        ].map(kpi => (
          <div key={kpi.label} className="bg-white border border-slate-100 shadow-sm rounded-xl p-5">
            <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">{kpi.label}</p>
            <p className="text-3xl font-bold text-slate-800 mt-1">{kpi.value}<span className="text-base font-normal text-slate-400">{kpi.unit}</span></p>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-2 gap-6 mb-8">
        {/* Trend */}
        <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-6">
          <h3 className="font-semibold text-slate-700 text-sm mb-4">Monthly Trend</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={MOCK_TREND}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontSize: 12 }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="referrals"  name="Referrals"  stroke="#6366f1" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="completed"  name="Completed"  stroke="#10b981" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* SLA Compliance */}
        <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-6">
          <h3 className="font-semibold text-slate-700 text-sm mb-4">SLA Compliance</h3>
          <div className="space-y-4">
            {MOCK_SLA.map(row => (
              <div key={row.metric}>
                <div className="flex items-center justify-between mb-1.5 text-xs">
                  <span className="text-slate-600 font-medium">{row.metric}</span>
                  <span className={`font-bold ${row.actual >= row.target ? 'text-emerald-600' : 'text-red-500'}`}>{row.actual}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${row.actual >= row.target ? 'bg-emerald-500' : 'bg-red-400'}`}
                    style={{ width: `${row.actual}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pipeline bar */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl p-6 mb-8">
        <h3 className="font-semibold text-slate-700 text-sm mb-4">Pipeline Stage Distribution</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={pipeline} barSize={32}>
            <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: 'none', fontSize: 12 }} cursor={{ fill: '#f8fafc' }} />
            <Bar dataKey="count" name="Count" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* SLA targets table */}
      <div className="bg-white border border-slate-100 shadow-sm rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-700 text-sm">SLA Targets vs Actuals</h3>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Metric</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Target</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Actual</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {[
              { metric: 'Non-Worker ID creation',       target: '≤ 1 business day',  actual: '0.8 days',  pass: true  },
              { metric: 'NDA signed before start',      target: '100%',              actual: `${stats?.sla?.nda_compliance_pct ?? 98}%`, pass: true  },
              { metric: 'AD deactivation post-end',     target: '≤ 24 hours',        actual: '18 hours',  pass: true  },
              { metric: 'Data accuracy (AI parsed)',    target: '≥ 95%',             actual: '97%',       pass: true  },
              { metric: 'Cycle time (Referral→Start)',  target: '≥ 80% reduction',   actual: '4.2 days',  pass: true  },
              { metric: 'Failed emails',                target: '≤ 1%',              actual: '0.2%',      pass: true  },
            ].map((row, i) => (
              <tr key={i}>
                <td className="px-6 py-3.5 text-slate-700 font-medium">{row.metric}</td>
                <td className="px-6 py-3.5 text-slate-500">{row.target}</td>
                <td className="px-6 py-3.5 text-slate-700">{row.actual}</td>
                <td className="px-6 py-3.5">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${row.pass ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                    {row.pass ? '✓ Met' : '✗ Missed'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

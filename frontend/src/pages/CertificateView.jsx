import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Download, Printer, ArrowLeft, Loader2, Award } from 'lucide-react'
import api from '../api/client'
import { downloadFile } from '../api/download'

export default function CertificateView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [intern, setIntern] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/interns/${id}`)
      .then(r => setIntern(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [id])

  function handleDownload() {
    downloadFile(`/interns/${id}/certificate/download`, `Certificate_${intern?.candidate_name ?? id}.pdf`)
  }

  function handlePrint() {
    window.print()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    )
  }

  if (!intern) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <p className="text-slate-500">Intern not found</p>
      </div>
    )
  }

  if (!intern.certificate_issued) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <Award className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-600 font-medium">Certificate Not Issued Yet</p>
          <p className="text-slate-400 text-sm mt-1">HR will issue the certificate after the internship is completed.</p>
          <button onClick={() => navigate(-1)} className="mt-4 text-sm text-indigo-600 hover:underline">← Go back</button>
        </div>
      </div>
    )
  }

  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="min-h-screen bg-slate-200 py-8 px-4">
      {/* Action bar — hidden when printing */}
      <div className="max-w-4xl mx-auto mb-6 flex items-center justify-between print:hidden">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-800"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex gap-3">
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white rounded-lg text-sm text-slate-600 hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium"
          >
            <Download className="w-4 h-4" /> Download PDF
          </button>
        </div>
      </div>

      {/* Certificate */}
      <div
        id="certificate"
        className="max-w-4xl mx-auto bg-white shadow-2xl"
        style={{
          aspectRatio: '1.414 / 1',
          position: 'relative',
          padding: '0',
          overflow: 'hidden',
          fontFamily: 'Georgia, serif',
        }}
      >
        {/* Outer border */}
        <div style={{
          position: 'absolute', inset: 12,
          border: '3px solid #4f46e5',
          zIndex: 1, pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', inset: 18,
          border: '1px solid #c7d2fe',
          zIndex: 1, pointerEvents: 'none',
        }} />

        {/* Header band */}
        <div style={{
          background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
          padding: '28px 40px 22px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column',
        }}>
          <p style={{ color: '#fff', fontSize: 26, fontWeight: 700, letterSpacing: 3, margin: 0, fontFamily: 'Inter, sans-serif' }}>
            INTERN FLOW
          </p>
          <p style={{ color: '#c7d2fe', fontSize: 11, margin: '4px 0 0', letterSpacing: 2, fontFamily: 'Inter, sans-serif' }}>
            INTERNSHIP PROGRAM  ·  CERTIFICATE OF COMPLETION
          </p>
        </div>

        {/* Body */}
        <div style={{ textAlign: 'center', padding: '32px 60px 0' }}>
          <p style={{ color: '#94a3b8', fontSize: 13, margin: '0 0 8px', letterSpacing: 1 }}>
            THIS IS TO CERTIFY THAT
          </p>

          {/* Name */}
          <p style={{
            fontSize: 46, fontWeight: 700, color: '#1e293b',
            margin: '0 0 4px', lineHeight: 1.1,
            fontFamily: 'Georgia, serif',
          }}>
            {intern.candidate_name}
          </p>
          <div style={{ width: 180, height: 2, background: '#4f46e5', margin: '6px auto 20px' }} />

          <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 6px' }}>
            has successfully completed an Unpaid Internship in the&nbsp;
            <strong style={{ color: '#1e293b' }}>{intern.department}</strong>&nbsp;department
          </p>

          <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 4px' }}>
            working on the project:
          </p>
          <p style={{ color: '#1e293b', fontSize: 16, fontWeight: 600, margin: '0 0 12px', fontStyle: 'italic' }}>
            "{intern.project_title}"
          </p>

          <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 4px' }}>
            under the mentorship of&nbsp;<strong style={{ color: '#1e293b' }}>{intern.mentor_name}</strong>
          </p>
          <p style={{ color: '#64748b', fontSize: 13, margin: 0 }}>
            from&nbsp;<strong style={{ color: '#1e293b' }}>{intern.start_date}</strong>
            &nbsp;to&nbsp;
            <strong style={{ color: '#1e293b' }}>{intern.actual_end || intern.end_date}</strong>
          </p>
        </div>

        {/* Signatures */}
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          padding: '24px 80px 20px', marginTop: 'auto',
        }}>
          {[
            { label: 'Program Director', name: 'Intern Flow' },
            { label: 'HR Manager', name: 'Human Resources' },
          ].map(sig => (
            <div key={sig.label} style={{ textAlign: 'center', width: 160 }}>
              <div style={{ borderBottom: '1.5px solid #94a3b8', marginBottom: 6, paddingBottom: 4 }}>
                <p style={{
                  fontFamily: 'Georgia, serif', fontStyle: 'italic',
                  fontSize: 18, color: '#4f46e5', margin: 0,
                }}>
                  {sig.name}
                </p>
              </div>
              <p style={{ fontSize: 10, color: '#94a3b8', margin: 0, letterSpacing: 0.5 }}>{sig.label}</p>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          background: '#f8faff', borderTop: '1px solid #e0e7ff',
          padding: '8px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <p style={{ fontSize: 9, color: '#94a3b8', margin: 0, fontFamily: 'Inter, sans-serif' }}>
            Certificate ID: CERT-{id}-{Date.now().toString(36).toUpperCase()}
          </p>
          <p style={{ fontSize: 9, color: '#94a3b8', margin: 0, fontFamily: 'Inter, sans-serif' }}>
            Issued on {today} · Intern Flow Platform
          </p>
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body { margin: 0; background: white; }
          #certificate { box-shadow: none; max-width: 100%; }
        }
      `}</style>
    </div>
  )
}

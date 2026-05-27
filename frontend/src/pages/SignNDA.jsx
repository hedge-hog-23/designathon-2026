import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { GraduationCap, CheckCircle, AlertTriangle, Loader2, FileText, PenLine, Trash2 } from 'lucide-react'
import api from '../api/client'
import { downloadFile } from '../api/download'

const NDA_TEXT = (name, dept, startDate, endDate) => `
NON-DISCLOSURE AGREEMENT
Unpaid Internship Program

This Non-Disclosure Agreement ("Agreement") is entered into as of the date of signing between:

COMPANY: Hexaware Technologies ("Company"), a technology company facilitating internship programs.

INTERN: ${name || 'Candidate'} ("Intern"), joining the ${dept || 'Company'} department from ${startDate || 'TBD'} to ${endDate || 'TBD'}.

1. CONFIDENTIAL INFORMATION
   "Confidential Information" means any and all non-public information disclosed to the Intern during the internship, including but not limited to: business strategies, technical data, trade secrets, product plans, client information, financial information, marketing plans, source code, algorithms, and any other proprietary information.

2. OBLIGATIONS OF THE INTERN
   The Intern agrees to:
   (a) Hold all Confidential Information in strict confidence;
   (b) Not disclose Confidential Information to any third party without prior written consent from the Company;
   (c) Use Confidential Information solely for the purpose of performing internship duties;
   (d) Not copy, reproduce, or distribute Confidential Information without authorization;
   (e) Promptly notify the Company of any unauthorized disclosure or use.

3. EXCLUSIONS
   This Agreement does not apply to information that:
   (a) Is or becomes publicly available through no fault of the Intern;
   (b) Was already known to the Intern before disclosure;
   (c) Is independently developed by the Intern without use of Confidential Information;
   (d) Is required to be disclosed by law or court order, provided the Intern gives advance notice.

4. INTELLECTUAL PROPERTY
   All work product, inventions, discoveries, improvements, and creative works developed by the Intern during the internship, whether or not patentable, shall be the exclusive property of the Company. The Intern hereby assigns all such rights to the Company.

5. UNPAID INTERNSHIP ACKNOWLEDGEMENT
   The Intern acknowledges and confirms that this is an unpaid internship for educational and professional development purposes. No monetary compensation, benefits, or employment relationship is created by this Agreement or the internship program.

6. RETURN OF MATERIALS
   Upon termination of the internship or upon request, the Intern agrees to promptly return or destroy all Confidential Information and any copies thereof.

7. DURATION
   The obligations under this Agreement shall remain in effect during the internship period and for a period of two (2) years following its conclusion.

8. REMEDIES
   The Intern acknowledges that breach of this Agreement may cause irreparable harm to the Company for which monetary damages may be inadequate. The Company shall be entitled to seek equitable relief, including injunctions, in addition to all other remedies.

9. GOVERNING LAW
   This Agreement shall be governed by and construed in accordance with applicable law. Any disputes shall be resolved through binding arbitration.

10. ENTIRE AGREEMENT
    This Agreement constitutes the entire understanding between the parties with respect to confidentiality and supersedes all prior discussions on the subject matter herein.

BY SIGNING THIS AGREEMENT, THE INTERN CONFIRMS THEY HAVE READ, UNDERSTOOD, AND AGREE TO BE BOUND BY ALL TERMS AND CONDITIONS SET FORTH HEREIN.
`.trim()

// ─── Canvas Signature Pad ────────────────────────────────
function SignaturePad({ onSigned, onCleared }) {
  const canvasRef = useRef(null)
  const drawing   = useRef(false)
  const [isEmpty, setIsEmpty] = useState(true)

  function getXY(e, canvas) {
    const rect = canvas.getBoundingClientRect()
    const src  = e.touches?.[0] ?? e
    return {
      x: (src.clientX - rect.left) * (canvas.width  / rect.width),
      y: (src.clientY - rect.top)  * (canvas.height / rect.height),
    }
  }

  function startDraw(e) {
    e.preventDefault()
    const canvas = canvasRef.current
    const ctx    = canvas.getContext('2d')
    const pt     = getXY(e, canvas)
    ctx.beginPath()
    ctx.moveTo(pt.x, pt.y)
    drawing.current = true
    setIsEmpty(false)
  }

  function draw(e) {
    if (!drawing.current) return
    e.preventDefault()
    const canvas = canvasRef.current
    const ctx    = canvas.getContext('2d')
    const pt     = getXY(e, canvas)
    ctx.lineTo(pt.x, pt.y)
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth   = 2.5
    ctx.lineCap     = 'round'
    ctx.lineJoin    = 'round'
    ctx.stroke()
    onSigned?.(canvas.toDataURL('image/png'))
  }

  function endDraw() { drawing.current = false }

  function clear() {
    const canvas = canvasRef.current
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
    setIsEmpty(true)
    onCleared?.()
  }

  return (
    <div>
      <div className={`rounded-xl overflow-hidden border-2 transition-colors ${isEmpty ? 'border-dashed border-slate-300' : 'border-indigo-300'}`}>
        <canvas
          ref={canvasRef}
          width={520}
          height={150}
          className="w-full touch-none bg-white cursor-crosshair block"
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
        <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-t border-slate-100">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <PenLine className="w-3.5 h-3.5" />
            {isEmpty ? 'Draw your signature above with mouse or touch' : '✓ Signature captured'}
          </p>
          {!isEmpty && (
            <button
              onClick={clear}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────
export default function SignNDA() {
  const { id } = useParams()
  const navigate = useNavigate()
  const scrollRef = useRef(null)

  const [intern, setIntern]           = useState(null)
  const [loading, setLoading]         = useState(true)
  const [hasScrolled, setHasScrolled] = useState(false)
  const [agreed, setAgreed]           = useState(false)
  const [signatureData, setSignatureData] = useState(null) // base64 PNG
  const [signing, setSigning]         = useState(false)
  const [signed, setSigned]           = useState(false)
  const [signedAt, setSignedAt]       = useState(null)
  const [error, setError]             = useState('')

  useEffect(() => {
    api.get(`/interns/${id}`)
      .then(r => {
        setIntern(r.data.data)
        if (r.data.data.nda_status === 'signed') {
          setSigned(true)
          setSignedAt(r.data.data.nda_signed_at)
        }
      })
      .catch(() => setError('Could not load intern details.'))
      .finally(() => setLoading(false))
  }, [id])

  function handleScroll(e) {
    const el = e.target
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) setHasScrolled(true)
  }

  async function handleSign() {
    if (!signatureData) return
    setSigning(true)
    setError('')
    try {
      const now = new Date().toISOString()
      await api.post('/nda/sign-callback', {
        intern_id:     parseInt(id),
        signature_ref: signatureData,   // base64 PNG of the drawn signature
        signed_at:     now,
      })
      setSigned(true)
      setSignedAt(now)
    } catch (e) {
      setError(e.response?.data?.detail ?? 'Signing failed. Please try again.')
    } finally {
      setSigning(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    )
  }

  const ndaText = NDA_TEXT(
    intern?.candidate_name,
    intern?.department,
    intern?.start_date,
    intern?.end_date,
  )

  const canSign = hasScrolled && agreed && !!signatureData

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <GraduationCap className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-slate-800">Hexaware</span>
          <span className="text-slate-300">|</span>
          <span className="text-sm text-slate-500">Document Signing Portal</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <div className="w-2 h-2 rounded-full bg-emerald-400" />
          Secure · Encrypted
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 py-10">
        {/* ── Already signed ── */}
        {signed ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-10 text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-5">
              <CheckCircle className="w-10 h-10 text-emerald-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-800 mb-2">NDA Signed Successfully</h1>
            <p className="text-slate-500 mb-1">
              <strong>{intern?.candidate_name}</strong> has digitally signed the Non-Disclosure Agreement.
            </p>
            {signedAt && (
              <p className="text-sm text-slate-400 mb-6">
                Signed on {new Date(signedAt).toLocaleString()}
              </p>
            )}

            {/* Signature preview from base64 — only if captured this session */}
            {signatureData && (
              <div className="inline-block bg-slate-50 border border-slate-200 rounded-xl px-5 py-3 mb-6">
                <p className="text-xs text-slate-400 mb-2">Your Signature</p>
                <img src={signatureData} alt="Signature" className="max-h-16 mx-auto" style={{ filter: 'invert(0)' }} />
              </div>
            )}

            <div className="flex gap-3 justify-center">
              <button
                onClick={() => downloadFile(`/nda/${id}/download`, `NDA_${intern?.candidate_name ?? id}.pdf`)}
                className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition-colors"
              >
                <FileText className="w-4 h-4" /> Download Signed NDA
              </button>
              <button
                onClick={() => navigate(-1)}
                className="px-5 py-2.5 border border-slate-200 text-slate-600 text-sm rounded-xl hover:bg-slate-50"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Document info */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-6 h-6 text-indigo-600" />
                </div>
                <div className="flex-1">
                  <h1 className="text-lg font-bold text-slate-800">Non-Disclosure Agreement</h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Between <strong>Hexaware Technologies</strong> and <strong>{intern?.candidate_name}</strong>
                  </p>
                  <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-500">
                    <span>📁 Department: <strong>{intern?.department || 'N/A'}</strong></span>
                    <span>📅 Period: <strong>{intern?.start_date} – {intern?.end_date}</strong></span>
                    <span>👤 Mentor: <strong>{intern?.mentor_name}</strong></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Agreement text */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 mb-6 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-semibold text-slate-700 text-sm">Agreement Document</h2>
                {!hasScrolled
                  ? <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-full">↓ Scroll to read the full agreement</span>
                  : <span className="text-xs text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Fully read</span>
                }
              </div>
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="px-8 py-6 h-80 overflow-y-auto text-sm text-slate-600 leading-relaxed whitespace-pre-wrap font-mono bg-slate-50/50"
              >
                {ndaText}
              </div>
            </div>

            {/* Signing section */}
            <div className={`bg-white rounded-2xl shadow-sm border transition-all ${hasScrolled ? 'border-slate-100' : 'border-slate-100 opacity-60 pointer-events-none'} p-6`}>
              {!hasScrolled && (
                <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 px-4 py-2.5 rounded-xl mb-4">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  Please scroll through and read the entire agreement before signing.
                </div>
              )}

              {/* Checkbox */}
              <label className="flex items-start gap-3 cursor-pointer mb-6">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={e => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-indigo-600 flex-shrink-0"
                />
                <p className="text-sm text-slate-700">
                  I have read, understood, and agree to be bound by all terms and conditions of this Non-Disclosure Agreement.
                </p>
              </label>

              {agreed && (
                <div className="space-y-5">
                  {/* Signature pad */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Draw your signature below
                    </label>
                    <p className="text-xs text-slate-400 mb-3">
                      Use your mouse or finger to draw your signature. This constitutes your legal digital signature.
                    </p>
                    <SignaturePad
                      onSigned={data => setSignatureData(data)}
                      onCleared={() => setSignatureData(null)}
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-red-500 bg-red-50 px-4 py-2 rounded-xl flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
                    </p>
                  )}

                  <button
                    onClick={handleSign}
                    disabled={signing || !canSign}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                  >
                    {signing
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing…</>
                      : <><PenLine className="w-4 h-4" /> Sign Agreement Digitally</>}
                  </button>

                  {!signatureData && (
                    <p className="text-xs text-amber-600 text-center flex items-center justify-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Draw your signature above to enable signing
                    </p>
                  )}

                  <p className="text-xs text-slate-400 text-center">
                    By clicking "Sign Agreement Digitally", you are providing a legally binding electronic signature.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

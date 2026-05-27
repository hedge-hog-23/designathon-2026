import { useState, useRef, useEffect } from 'react'
import { Bot, Send, Loader2, Sparkles, RefreshCw } from 'lucide-react'
import api from '../api/client'

const SUGGESTIONS = [
  'What is the NDA policy for interns?',
  'How long does onboarding take?',
  'What are the working hours for interns?',
  'Can an internship be extended?',
  'What happens after the internship ends?',
]

function Message({ msg }) {
  const isUser = msg.role === 'user'
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isUser ? 'bg-indigo-600 text-white text-xs font-bold' : 'bg-indigo-100'}`}>
        {isUser ? 'You' : <Bot className="w-4 h-4 text-indigo-600" />}
      </div>
      <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${isUser ? 'bg-indigo-600 text-white rounded-tr-sm' : 'bg-white border border-slate-100 text-slate-700 rounded-tl-sm shadow-sm'}`}>
        {msg.content}
        {msg.sources?.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
            {msg.sources.map((s, i) => (
              <span key={i} className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{s}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Chatbot() {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: "Hi! I'm your HR Assistant for Intern Flow. Ask me anything about internship policies, onboarding steps, NDA requirements, or program guidelines." }
  ])
  const [input, setInput]     = useState('')
  const [loading, setLoading] = useState(false)
  const [indexing, setIndexing] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function buildIndex() {
    setIndexing(true)
    try {
      await api.post('/chatbot/build-index')
      setMessages(p => [...p, { role: 'assistant', content: '✅ Knowledge base indexed successfully! I can now answer questions from your policy documents.' }])
    } catch (e) {
      setMessages(p => [...p, { role: 'assistant', content: '⚠️ Failed to build index. Please ensure PDF documents are in the docs/ folder.' }])
    } finally {
      setIndexing(false)
    }
  }

  async function send(text) {
    const q = (text ?? input).trim()
    if (!q) return
    setInput('')
    setMessages(p => [...p, { role: 'user', content: q }])
    setLoading(true)
    try {
      const { data } = await api.post('/chatbot/chat', { question: q })
      setMessages(p => [...p, {
        role: 'assistant',
        content: data.data.answer,
        sources: data.data.sources,
      }])
    } catch (e) {
      setMessages(p => [...p, { role: 'assistant', content: '⚠️ Sorry, I encountered an error. Please try again.' }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-screen max-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-slate-100 px-8 py-5 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center">
            <Bot className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h1 className="font-bold text-slate-800">HR Assistant</h1>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <p className="text-xs text-slate-400">Powered by RAG + Groq LLaMA</p>
            </div>
          </div>
        </div>
        <button
          onClick={buildIndex}
          disabled={indexing}
          className="flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 disabled:opacity-60"
        >
          {indexing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Rebuild Index
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-4 bg-slate-50">
        {messages.map((m, i) => <Message key={i} msg={m} />)}
        {loading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
              <Bot className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="bg-white border border-slate-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
              <div className="flex gap-1.5 items-center h-5">
                {[0, 1, 2].map(i => (
                  <div key={i} className="w-2 h-2 rounded-full bg-indigo-300 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Suggestions */}
      {messages.length <= 1 && (
        <div className="px-8 pb-3 flex gap-2 flex-wrap flex-shrink-0">
          {SUGGESTIONS.map((s, i) => (
            <button key={i} onClick={() => send(s)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-full text-slate-600 hover:bg-slate-50 hover:border-indigo-300 transition-colors">
              <Sparkles className="w-3 h-3 text-indigo-400" /> {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="bg-white border-t border-slate-100 px-6 py-4 flex-shrink-0">
        <div className="flex items-center gap-3 max-w-3xl mx-auto">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Ask about internship policies, NDA, onboarding…"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50"
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || loading}
            className="w-11 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center disabled:opacity-50 transition-colors flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

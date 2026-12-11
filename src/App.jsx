import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import ReactMarkdown from 'react-markdown'
import {
  Terminal,
  Plus,
  MessageSquare,
  BookOpen,
  Users,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  LogIn,
  LogOut,
  Trash2,
  Menu,
  X,
  Clock,
  MapPin,
  GraduationCap,
} from 'lucide-react'
import TacticalCursor from './components/TacticalCursor'
import GlowCard from './components/GlowCard'
import GlyphMorphText from './components/GlyphMorphText'
import TopoBackground from './components/TopoBackground'
import { supabase } from './lib/supabase'

const QUICK_PROMPTS = [
  { icon: Clock, label: 'Lab Timings', query: 'When are the CSE lab sessions scheduled this week?' },
  { icon: GraduationCap, label: 'Attendance Policy', query: 'What is the minimum attendance requirement?' },
  { icon: MapPin, label: 'Faculty & Rooms', query: 'Where is the CSE department office located?' },
]

const NAV_ITEMS = [
  { id: 'chat', label: 'Helpdesk Chat', icon: MessageSquare },
  { id: 'study', label: 'Study Agent', icon: BookOpen },
  { id: 'community', label: 'Community Hub', icon: Users },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('chat')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [input, setInput] = useState('')
  const [voiceOutput, setVoiceOutput] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [messages, setMessages] = useState([])

  // Auth & Persistent Sessions
  const [user, setUser] = useState(null)
  const [sessions, setSessions] = useState([])
  const [currentSessionId, setCurrentSessionId] = useState(null)

  const bottomRef = useRef(null)
  const recognitionRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isThinking])

  useEffect(() => {
    if (!voiceOutput && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [voiceOutput])

  const loadSessions = useCallback(async (userId) => {
    if (!supabase || !userId) return
    const { data, error } = await supabase
      .from('ui_chat_sessions')
      .select('id, title, mode, messages, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(20)

    if (!error && data) {
      setSessions(data)
    }
  }, [])

  // Subscribe to Supabase Auth state
  useEffect(() => {
    if (!supabase) return

    supabase.auth.getSession().then(({ data }) => {
      const activeUser = data.session?.user ?? null
      setUser(activeUser)
      if (activeUser) loadSessions(activeUser.id)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const activeUser = session?.user ?? null
      setUser(activeUser)
      if (activeUser) {
        loadSessions(activeUser.id)
      } else {
        setSessions([])
        setCurrentSessionId(null)
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [loadSessions])

  const handleGoogleSignIn = async () => {
    if (!supabase) {
      alert('Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env and restart npm run dev.')
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) alert(`Sign-in error: ${error.message}`)
  }

  const handleSignOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setMessages([])
    setCurrentSessionId(null)
  }

  const saveSessionToDb = async (updatedMessages, firstPromptText, sessionMode) => {
    if (!supabase || !user) return

    if (currentSessionId) {
      const { data, error } = await supabase
        .from('ui_chat_sessions')
        .update({
          messages: updatedMessages,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentSessionId)
        .select('id, title, mode, messages, updated_at')
        .single()

      if (!error && data) {
        setSessions((prev) => [data, ...prev.filter((s) => s.id !== data.id)])
      }
    } else {
      const title =
        firstPromptText.length > 40 ? `${firstPromptText.slice(0, 40)}...` : firstPromptText

      const { data, error } = await supabase
        .from('ui_chat_sessions')
        .insert({
          user_id: user.id,
          title,
          mode: sessionMode,
          messages: updatedMessages,
        })
        .select('id, title, mode, messages, updated_at')
        .single()

      if (!error && data) {
        setCurrentSessionId(data.id)
        setSessions((prev) => [data, ...prev])
      }
    }
  }

  const openSession = (session) => {
    setCurrentSessionId(session.id)
    setMessages(Array.isArray(session.messages) ? session.messages : [])
    setActiveTab(session.mode === 'study' ? 'study' : 'chat')
    setSidebarOpen(false)
  }

  const deleteSession = async (e, id) => {
    e.stopPropagation()
    if (!supabase) return

    const { error } = await supabase.from('ui_chat_sessions').delete().eq('id', id)
    if (!error) {
      setSessions((prev) => prev.filter((s) => s.id !== id))
      if (currentSessionId === id) {
        setCurrentSessionId(null)
        setMessages([])
      }
    }
  }

  const speakText = (text) => {
    if (!voiceOutput || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const clean = text.replace(/[*#`]/g, '')
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.rate = 1.03
    window.speechSynthesis.speak(utterance)
  }

  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try Chrome or Edge.')
      return
    }

    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'
    recognition.interimResults = false

    recognition.onstart = () => setIsListening(true)
    recognition.onend = () => setIsListening(false)
    recognition.onerror = () => setIsListening(false)
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || ''
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
      }
    }

    recognitionRef.current = recognition
    recognition.start()
  }

  const sendMessage = async (text) => {
    const trimmed = text.trim()
    if (!trimmed || isThinking) return

    const userMsg = { id: Date.now(), role: 'user', text: trimmed }
    const prevMessages = messages
    const mode = activeTab === 'study' ? 'study' : 'chat'

    setMessages([...prevMessages, userMsg])
    setInput('')
    setIsThinking(true)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 35000)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: prevMessages,
          mode,
        }),
      })

      const rawText = await res.text()
      let data = {}
      try {
        data = JSON.parse(rawText)
      } catch {
        throw new Error(`Unexpected server response (${res.status})`)
      }

      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`)

      const assistantMsg = { id: Date.now() + 1, role: 'assistant', text: data.reply }
      const finalMessages = [...prevMessages, userMsg, assistantMsg]

      setMessages(finalMessages)
      speakText(data.reply)
      await saveSessionToDb(finalMessages, trimmed, mode)
    } catch (err) {
      const errMsg =
        err.name === 'AbortError'
          ? 'Request timed out after 35s. Check your terminal for Gemini API logs.'
          : err.message
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', text: `[SYSTEM ERROR] ${errMsg}` },
      ])
    } finally {
      clearTimeout(timeoutId)
      setIsThinking(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  return (
    <div className="h-screen w-screen bg-base text-zinc-100 flex overflow-hidden">
      <div className="crt-overlay" />
      <TacticalCursor />

      {/* --- SIDEBAR --- */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-68 bg-panel border-r border-line flex flex-col transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 bg-accent animate-pulse" />
            <GlyphMorphText
              text="CAMPUS // OS"
              triggerOnHover
              speed={22}
              className="font-mono text-xs font-bold tracking-[0.2em] uppercase cursor-pointer"
            />
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              setMessages([])
              setCurrentSessionId(null)
              setActiveTab('chat')
              setSidebarOpen(false)
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-accent text-zinc-950 font-mono text-xs font-bold uppercase tracking-wider hover:brightness-110 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <GlyphMorphText text="New Session" triggerOnHover speed={20} step={0.8} />
          </motion.button>
        </div>

        <nav className="px-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id
            return (
              <button
                key={id}
                onClick={() => {
                  setActiveTab(id)
                  setSidebarOpen(false)
                }}
                className={`relative w-full flex items-center gap-3 px-3 py-2 text-sm transition cursor-pointer ${
                  isActive ? 'text-accent' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeNav"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-zinc-900 border border-accent/60"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <GlyphMorphText
                  text={label}
                  triggerOnHover
                  speed={22}
                  step={0.9}
                  className="relative z-10"
                />
              </button>
            )
          })}
        </nav>

        {/* Synced Chat History */}
        <div className="mt-6 px-4 flex-1 overflow-y-auto">
          <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-zinc-500 mb-2">
            Recent Logs
          </p>

          {!user ? (
            <p className="text-xs text-zinc-500 border border-dashed border-line p-3 leading-relaxed">
              Sign in with Google to save and sync your chat sessions.
            </p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-zinc-500 px-1">No saved logs yet. Start a query.</p>
          ) : (
            <div className="space-y-1">
              {sessions.map((session) => {
                const isSelected = currentSessionId === session.id
                return (
                  <motion.div
                    key={session.id}
                    whileHover={{ x: 3 }}
                    onClick={() => openSession(session)}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 text-xs border-l-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-900 text-accent border-accent'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/70 border-transparent hover:border-accent/60'
                    }`}
                  >
                    <span className="truncate">{session.title}</span>
                    <button
                      type="button"
                      onClick={(e) => deleteSession(e, session.id)}
                      title="Delete session"
                      className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>

        {/* Auth Footer */}
        <div className="p-3 border-t border-line">
          {user ? (
            <div className="flex items-center justify-between gap-2 border border-line bg-zinc-900/70 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-100 truncate">
                  {user.user_metadata?.full_name || 'Student'}
                </p>
                <p className="font-mono text-[10px] text-zinc-500 truncate">{user.email}</p>
              </div>
              <button
                onClick={handleSignOut}
                title="Sign Out"
                className="p-1.5 text-zinc-400 hover:text-red-400 transition cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 border border-line bg-zinc-900/70 hover:border-accent/60 text-xs font-mono uppercase tracking-wider transition cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-accent" />
              Google Sign In
            </motion.button>
          )}
        </div>
      </aside>

      {/* --- MAIN WORKSPACE --- */}
      <main className="flex-1 flex flex-col min-w-0 bg-base relative overflow-hidden">
        <TopoBackground />

        <div className="relative z-10 flex-1 flex flex-col min-h-0">
          <header className="h-14 px-4 md:px-6 border-b border-line bg-base/70 backdrop-blur-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="md:hidden text-zinc-300 hover:text-white"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="font-mono text-xs text-zinc-400 uppercase tracking-widest">
                MODULE //{' '}
                <GlyphMorphText
                  text={activeTab}
                  speed={24}
                  step={0.5}
                  className="text-zinc-100"
                />
              </span>
            </div>

            <motion.button
              whileTap={{ scale: 0.94 }}
              onClick={() => setVoiceOutput(!voiceOutput)}
              title="Toggle Voice Reply"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 border font-mono text-[11px] uppercase transition cursor-pointer ${
                voiceOutput
                  ? 'border-accent text-accent bg-accent/10'
                  : 'border-line text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {voiceOutput ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{voiceOutput ? 'Voice On' : 'Voice Off'}</span>
            </motion.button>
          </header>

          <AnimatePresence mode="wait">
            {activeTab === 'community' ? (
              <motion.div
                key="community"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="flex-1 flex items-center justify-center p-6"
              >
                <div className="border border-line bg-panel/95 p-8 max-w-md w-full text-center space-y-3">
                  <Terminal className="w-8 h-8 text-accent mx-auto" />
                  <h2 className="text-xl font-bold uppercase tracking-wide font-mono">
                    <GlyphMorphText text="Community Hub" speed={28} step={0.5} />
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Ready to build the shared student feed and Q&amp;A board next.
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="workspace"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex-1 flex flex-col min-h-0"
              >
                <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
                  {messages.length === 0 ? (
                    <div className="max-w-2xl mx-auto h-full flex flex-col justify-center space-y-8">
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-3"
                      >
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-accent/40 bg-accent/10 font-mono text-[11px] text-accent uppercase tracking-widest">
                          <span className="w-1.5 h-1.5 bg-accent animate-pulse" />
                          <GlyphMorphText
                            text={activeTab === 'study' ? 'Study Mode Active' : 'Ready for Queries'}
                            delay={120}
                            speed={24}
                          />
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
                          <GlyphMorphText text="Campus Helpdesk" delay={180} speed={26} />{' '}
                          <span className="text-accent">&amp;</span>{' '}
                          <GlyphMorphText text="Study Agent" delay={360} speed={26} />
                        </h1>
                        <p className="text-zinc-400 text-sm md:text-base max-w-xl">
                          {activeTab === 'study'
                            ? 'Ask for concept breakdowns, C/Python debugging, or lab viva prep.'
                            : 'Ask about lab schedules, attendance policies, faculty rooms, or syllabus prep.'}
                        </p>
                      </motion.div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {QUICK_PROMPTS.map(({ icon: Icon, label, query }, idx) => (
                          <GlowCard
                            key={label}
                            delay={0.1 + idx * 0.08}
                            onClick={() => sendMessage(query)}
                            className="p-4"
                          >
                            {({ hoverCount }) => (
                              <>
                                <Icon className="w-4 h-4 text-accent mb-3 relative z-10" />
                                <p className="font-mono text-xs uppercase tracking-wider text-zinc-200 group-hover:text-accent relative z-10">
                                  <GlyphMorphText
                                    text={label}
                                    delay={280 + idx * 100}
                                    speed={22}
                                    step={0.7}
                                    triggerSignal={hoverCount}
                                  />
                                </p>
                                <p className="text-xs text-zinc-500 mt-1 line-clamp-2 relative z-10">
                                  {query}
                                </p>
                              </>
                            )}
                          </GlowCard>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-3xl mx-auto space-y-4">
                      <AnimatePresence initial={false}>
                        {messages.map((msg) => (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 12, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[85%] px-4 py-3 text-sm leading-relaxed border ${
                                msg.role === 'user'
                                  ? 'bg-accent/15 border-accent/50 text-zinc-100 whitespace-pre-wrap'
                                  : 'bg-panel/95 border-line text-zinc-200'
                              }`}
                            >
                              <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                                {msg.role === 'user' ? (
                                  'YOU'
                                ) : (
                                  <GlyphMorphText text="AGENT // AI" speed={20} step={0.8} />
                                )}
                              </div>

                              {msg.role === 'user' ? (
                                msg.text
                              ) : (
                                <ReactMarkdown
                                  components={{
                                    h1: ({ children }) => (
                                      <h1 className="text-base font-bold text-accent mt-3 mb-1">
                                        {children}
                                      </h1>
                                    ),
                                    h2: ({ children }) => (
                                      <h2 className="text-sm font-bold text-accent mt-3 mb-1">
                                        {children}
                                      </h2>
                                    ),
                                    h3: ({ children }) => (
                                      <h3 className="text-sm font-bold text-zinc-100 mt-3 mb-1">
                                        {children}
                                      </h3>
                                    ),
                                    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                    ul: ({ children }) => (
                                      <ul className="list-disc pl-5 mb-2 space-y-1">{children}</ul>
                                    ),
                                    ol: ({ children }) => (
                                      <ol className="list-decimal pl-5 mb-2 space-y-1">{children}</ol>
                                    ),
                                    li: ({ children }) => <li className="text-zinc-200">{children}</li>,
                                    strong: ({ children }) => (
                                      <strong className="font-semibold text-white">{children}</strong>
                                    ),
                                    hr: () => <hr className="border-line my-3" />,
                                    code: ({ children }) => (
                                      <code className="px-1.5 py-0.5 bg-zinc-900 border border-line font-mono text-xs text-accent">
                                        {children}
                                      </code>
                                    ),
                                  }}
                                >
                                  {msg.text}
                                </ReactMarkdown>
                              )}
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>

                      {isThinking && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="flex justify-start"
                        >
                          <div className="px-4 py-3 border border-accent/40 bg-panel/95 font-mono text-xs text-accent flex items-center gap-2">
                            <span className="w-2 h-2 bg-accent animate-ping" />
                            <GlyphMorphText text="QUERYING KNOWLEDGE BASE..." speed={30} step={0.4} />
                          </div>
                        </motion.div>
                      )}
                      <div ref={bottomRef} />
                    </div>
                  )}
                </div>

                <div className="p-4 md:px-8 border-t border-line bg-base/75 backdrop-blur-sm">
                  <form
                    onSubmit={handleSubmit}
                    className="max-w-3xl mx-auto flex items-center gap-2 border border-line bg-panel p-2 focus-within:border-accent transition"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={toggleVoiceInput}
                      title="Voice Input"
                      className={`p-2.5 border transition cursor-pointer ${
                        isListening
                          ? 'border-red-500 bg-red-500/20 text-red-400 animate-pulse'
                          : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                      }`}
                    >
                      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </motion.button>

                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        activeTab === 'study'
                          ? 'Ask a study question or paste code to debug...'
                          : 'Enter campus query or study prompt...'
                      }
                      className="flex-1 bg-transparent px-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                    />

                    <motion.button
                      type="submit"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.95 }}
                      className="px-4 py-2 bg-accent text-zinc-950 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                    >
                      Send
                      <Send className="w-3.5 h-3.5" />
                    </motion.button>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}
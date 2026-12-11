import { useState, useRef, useEffect } from 'react'
import { motion } from 'motion/react'

export default function GlowCard({ children, onClick, className = '', delay = 0 }) {
  const [hoverCount, setHoverCount] = useState(0)
  const [isGlitching, setIsGlitching] = useState(false)
  const glitchTimer = useRef(null)

  useEffect(() => {
    return () => clearTimeout(glitchTimer.current)
  }, [])

  const handleMouseEnter = () => {
    setHoverCount((c) => c + 1)
    setIsGlitching(true)
    clearTimeout(glitchTimer.current)
    glitchTimer.current = setTimeout(() => setIsGlitching(false), 320)
  }

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      className={`glow-card group relative overflow-hidden text-left border border-line bg-panel/90 hover:border-accent/80 transition-colors cursor-pointer ${
        isGlitching ? 'glitch-active' : ''
      } ${className}`}
    >
      {/* Tactical L-brackets that snap into place on hover */}
      <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-accent opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
      <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-accent opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
      <span className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-accent opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
      <span className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-accent opacity-0 group-hover:opacity-100 transition-opacity duration-150" />

      {/* Fast glitch scanline sweep triggered each time you enter the card */}
      {hoverCount > 0 && (
        <span key={hoverCount} className="glitch-scan pointer-events-none absolute inset-0" />
      )}

      {typeof children === 'function' ? children({ hoverCount }) : children}
    </motion.button>
  )
}
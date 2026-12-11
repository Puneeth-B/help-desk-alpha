import { useEffect, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'motion/react'

export default function TacticalCursor() {
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [visible, setVisible] = useState(false)

  const mouseX = useMotionValue(-100)
  const mouseY = useMotionValue(-100)

  // Spring physics for the trailing outer reticle
  const ringX = useSpring(mouseX, { stiffness: 320, damping: 28, mass: 0.5 })
  const ringY = useSpring(mouseY, { stiffness: 320, damping: 28, mass: 0.5 })

  useEffect(() => {
    const move = (e) => {
      mouseX.set(e.clientX)
      mouseY.set(e.clientY)
      if (!visible) setVisible(true)

      const interactive = e.target.closest('button, a, input, textarea, [data-interactive]')
      setHovered(Boolean(interactive))
    }

    const down = () => setPressed(true)
    const up = () => setPressed(false)
    const leave = () => setVisible(false)

    window.addEventListener('mousemove', move)
    window.addEventListener('mousedown', down)
    window.addEventListener('mouseup', up)
    document.addEventListener('mouseleave', leave)

    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mousedown', down)
      window.removeEventListener('mouseup', up)
      document.removeEventListener('mouseleave', leave)
    }
  }, [mouseX, mouseY, visible])

  if (!visible) return null

  return (
    <div className="pointer-events-none fixed inset-0 z-50 hidden md:block">
     

      {/* Trailing tactical bracket reticle */}
      <motion.div
        className="fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 border border-accent/80"
        style={{ x: ringX, y: ringY }}
        animate={{
          width: hovered ? 40 : 24,
          height: hovered ? 40 : 24,
          rotate: hovered ? 45 : 0,
          scale: pressed ? 0.8 : 1,
          borderColor: hovered ? 'var(--color-accent)' : 'rgba(163, 230, 53, 0.55)',
        }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      />

      {/* Crisp center dot */}
      <motion.div
        className="fixed top-0 left-0 w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 bg-accent"
        style={{ x: mouseX, y: mouseY }}
        animate={{ scale: pressed ? 1.8 : 1 }}
      />
    </div>
  )
}
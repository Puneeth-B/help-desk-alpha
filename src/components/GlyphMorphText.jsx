import { useState, useEffect, useRef, useCallback } from 'react'

const GLYPHS =
  'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξπρστυφχψωΔΛΣΞЖФΨアイウエオカキクケコ01'

function scrambleAll(str) {
  return str
    .split('')
    .map((ch) => (ch === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
    .join('')
}

export default function GlyphMorphText({
  text,
  className = '',
  speed = 26,
  delay = 0,
  step = 0.6,
  triggerOnHover = false,
  triggerSignal = 0,
}) {
  const [display, setDisplay] = useState(() => scrambleAll(text))
  const intervalRef = useRef(null)
  const timeoutRef = useRef(null)

  const runDecode = useCallback(
    (startDelay = 0) => {
      clearInterval(intervalRef.current)
      clearTimeout(timeoutRef.current)
      setDisplay(scrambleAll(text))

      timeoutRef.current = setTimeout(() => {
        let revealed = 0

        intervalRef.current = setInterval(() => {
          setDisplay(
            text
              .split('')
              .map((char, index) => {
                if (char === ' ') return ' '
                if (index < revealed) return char
                return GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
              })
              .join('')
          )

          revealed += step
          if (revealed >= text.length) {
            clearInterval(intervalRef.current)
            setDisplay(text)
          }
        }, speed)
      }, startDelay)
    },
    [text, speed, step]
  )

  // Runs on initial open, when text changes (e.g. tab switch), or when a parent card hovers
  useEffect(() => {
    runDecode(triggerSignal > 0 ? 0 : delay)
    return () => {
      clearInterval(intervalRef.current)
      clearTimeout(timeoutRef.current)
    }
  }, [runDecode, delay, triggerSignal])

  return (
    <span
      onMouseEnter={triggerOnHover ? () => runDecode(0) : undefined}
      className={className}
    >
      {display}
    </span>
  )
}
import { useEffect, useRef } from 'react'

// --- TUNING KNOBS ---
const CELL_SIZE = 22          // Lower = smoother curves (18–26 is the sweet spot)
const DRIFT_SPEED = 0.000075  // Slow, calm continental drift
const REVEAL_RADIUS = 260     // Cursor spotlight radius in px
const CURSOR_WARP = 0.05      // Subtle live contour bend near cursor (set 0 for none)
const LEVELS = [-0.82, -0.64, -0.46, -0.28, -0.1, 0.08, 0.26, 0.44, 0.62, 0.8]

function hexToRgb(hex) {
  const clean = hex.replace('#', '').trim()
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = parseInt(full, 16)
  if (Number.isNaN(num)) return [163, 230, 53] // fallback lime
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function interp(a, b, level) {
  const diff = b - a
  return Math.abs(diff) < 1e-6 ? 0.5 : (level - a) / diff
}

// Smooth organic terrain heightfield
function sampleElevation(x, y, t, cx, cy, cursorAlpha) {
  const nx = x * 0.0038
  const ny = y * 0.0038

  let h =
    Math.sin(nx * 1.15 + t) * Math.cos(ny * 0.95 - t * 0.7) * 0.46 +
    Math.sin(nx * 2.05 - ny * 1.65 + t * 0.45) * 0.27 +
    Math.cos(nx * 0.65 + ny * 2.25 - t * 0.35) * 0.18 +
    Math.sin((nx + ny) * 1.35 + Math.cos(nx * 1.2 - t * 0.25)) * 0.21

  // Subtle live elevation ripple under the pointer
  if (CURSOR_WARP > 0 && cursorAlpha > 0.01) {
    const dx = x - cx
    const dy = y - cy
    const distSq = dx * dx + dy * dy
    const rSq = REVEAL_RADIUS * REVEAL_RADIUS
    if (distSq < rSq) {
      const falloff = 1 - distSq / rSq
      h += falloff * falloff * CURSOR_WARP * cursorAlpha
    }
  }

  return h
}

// Trace marching-squares segments for a grid region into two batched Path2Ds
function traceContours(grid, cols, rows, level, minC, maxC, minR, maxR, targetCtx) {
  const stride = cols + 1

  for (let r = minR; r <= maxR; r++) {
    const y = r * CELL_SIZE
    const rowOffset = r * stride
    const nextRowOffset = (r + 1) * stride

    for (let c = minC; c <= maxC; c++) {
      const tl = grid[rowOffset + c]
      const tr = grid[rowOffset + c + 1]
      const br = grid[nextRowOffset + c + 1]
      const bl = grid[nextRowOffset + c]

      const code =
        (tl >= level ? 8 : 0) |
        (tr >= level ? 4 : 0) |
        (br >= level ? 2 : 0) |
        (bl >= level ? 1 : 0)

      if (code === 0 || code === 15) continue

      const x = c * CELL_SIZE
      const top = () => [x + interp(tl, tr, level) * CELL_SIZE, y]
      const right = () => [x + CELL_SIZE, y + interp(tr, br, level) * CELL_SIZE]
      const bottom = () => [x + interp(bl, br, level) * CELL_SIZE, y + CELL_SIZE]
      const left = () => [x, y + interp(tl, bl, level) * CELL_SIZE]

      const line = (p1, p2) => {
        targetCtx.moveTo(p1[0], p1[1])
        targetCtx.lineTo(p2[0], p2[1])
      }

      switch (code) {
        case 1:
        case 14:
          line(left(), bottom())
          break
        case 2:
        case 13:
          line(bottom(), right())
          break
        case 3:
        case 12:
          line(left(), right())
          break
        case 4:
        case 11:
          line(top(), right())
          break
        case 5:
          line(left(), top())
          line(bottom(), right())
          break
        case 6:
        case 9:
          line(top(), bottom())
          break
        case 7:
        case 8:
          line(left(), top())
          break
        case 10:
          line(left(), bottom())
          line(top(), right())
          break
      }
    }
  }
}

export default function TopoBackground() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return

    const ctx = canvas.getContext('2d')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let cols = 0
    let rows = 0
    let grid = new Float32Array(0)
    let accentRgb = [163, 230, 53]

    // Smoothed pointer state relative to canvas
    const pointer = { tx: -999, ty: -999, x: -999, y: -999, active: false, alpha: 0 }

    const readThemeAccent = () => {
      const val = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-accent')
        .trim()
      if (val.startsWith('#')) accentRgb = hexToRgb(val)
    }

    const resize = () => {
      const rect = parent.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      cols = Math.ceil(width / CELL_SIZE)
      rows = Math.ceil(height / CELL_SIZE)
      grid = new Float32Array((cols + 1) * (rows + 1))
      readThemeAccent()
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(parent)

    const onMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect()
      pointer.tx = e.clientX - rect.left
      pointer.ty = e.clientY - rect.top
      if (!pointer.active) {
        pointer.x = pointer.tx
        pointer.y = pointer.ty
        pointer.active = true
      }
    }

    const onMouseLeave = () => {
      pointer.active = false
    }

    window.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseleave', onMouseLeave)

    let rafId = 0

    const render = (now) => {
      const t = reducedMotion ? 0 : now * DRIFT_SPEED

      // Smoothly ease cursor position and fade reveal in/out
      pointer.x += (pointer.tx - pointer.x) * 0.12
      pointer.y += (pointer.ty - pointer.y) * 0.12
      const targetAlpha = pointer.active ? 1 : 0
      pointer.alpha += (targetAlpha - pointer.alpha) * 0.08

      // Populate heightfield grid
      const stride = cols + 1
      for (let r = 0; r <= rows; r++) {
        const y = r * CELL_SIZE
        const offset = r * stride
        for (let c = 0; c <= cols; c++) {
          grid[offset + c] = sampleElevation(
            c * CELL_SIZE,
            y,
            t,
            pointer.x,
            pointer.y,
            pointer.alpha
          )
        }
      }

      ctx.clearRect(0, 0, width, height)

      // 1. AMBIENT CONTOURS (barely-there tactical lines)
      ctx.lineCap = 'round'

      // Minor lines
      ctx.beginPath()
      for (let i = 0; i < LEVELS.length; i++) {
        if (i % 3 === 0) continue
        traceContours(grid, cols, rows, LEVELS[i], 0, cols - 1, 0, rows - 1, ctx)
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.038)'
      ctx.lineWidth = 0.85
      ctx.stroke()

      // Index (major) lines
      ctx.beginPath()
      for (let i = 0; i < LEVELS.length; i += 3) {
        traceContours(grid, cols, rows, LEVELS[i], 0, cols - 1, 0, rows - 1, ctx)
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.075)'
      ctx.lineWidth = 1.15
      ctx.stroke()

      // 2. CURSOR-ILLUMINATED CONTOURS (noticeable near pointer, never harsh)
      if (pointer.alpha > 0.01) {
        const minC = Math.max(0, Math.floor((pointer.x - REVEAL_RADIUS) / CELL_SIZE))
        const maxC = Math.min(cols - 1, Math.ceil((pointer.x + REVEAL_RADIUS) / CELL_SIZE))
        const minR = Math.max(0, Math.floor((pointer.y - REVEAL_RADIUS) / CELL_SIZE))
        const maxR = Math.min(rows - 1, Math.ceil((pointer.y + REVEAL_RADIUS) / CELL_SIZE))

        const [r, g, b] = accentRgb

        // Minor lines illuminated
        const minorGrad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          8,
          pointer.x,
          pointer.y,
          REVEAL_RADIUS
        )
        minorGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.18 * pointer.alpha})`)
        minorGrad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${0.07 * pointer.alpha})`)
        minorGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.beginPath()
        for (let i = 0; i < LEVELS.length; i++) {
          if (i % 3 === 0) continue
          traceContours(grid, cols, rows, LEVELS[i], minC, maxC, minR, maxR, ctx)
        }
        ctx.strokeStyle = minorGrad
        ctx.lineWidth = 1
        ctx.stroke()

        // Major index lines illuminated
        const majorGrad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          8,
          pointer.x,
          pointer.y,
          REVEAL_RADIUS
        )
        majorGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.34 * pointer.alpha})`)
        majorGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${0.13 * pointer.alpha})`)
        majorGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.beginPath()
        for (let i = 0; i < LEVELS.length; i += 3) {
          traceContours(grid, cols, rows, LEVELS[i], minC, maxC, minR, maxR, ctx)
        }
        ctx.strokeStyle = majorGrad
        ctx.lineWidth = 1.4
        ctx.stroke()
      }

      // 3. SUBTLE ENDFIELD SURVEY CROSSHAIRS (+) & MICRO ELEVATION TAGS
      const tickGap = 150
      const [ar, ag, ab] = accentRgb
      ctx.font = '10px "JetBrains Mono", monospace'

      for (let ty = tickGap / 2; ty < height; ty += tickGap) {
        for (let tx = tickGap / 2; tx < width; tx += tickGap) {
          const dist = Math.hypot(tx - pointer.x, ty - pointer.y)
          const prox =
            pointer.alpha > 0.01 ? Math.max(0, 1 - dist / REVEAL_RADIUS) * pointer.alpha : 0

          ctx.strokeStyle =
            prox > 0.05
              ? `rgba(${ar}, ${ag}, ${ab}, ${0.09 + prox * 0.28})`
              : 'rgba(255, 255, 255, 0.065)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(tx - 4, ty)
          ctx.lineTo(tx + 4, ty)
          ctx.moveTo(tx, ty - 4)
          ctx.lineTo(tx, ty + 4)
          ctx.stroke()

          // Reveal faint elevation readout only when cursor sweeps close
          if (prox > 0.2) {
            const c = Math.min(cols, Math.round(tx / CELL_SIZE))
            const r = Math.min(rows, Math.round(ty / CELL_SIZE))
            const elev = ((grid[r * stride + c] + 1.2) * 100).toFixed(0)
            ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${prox * 0.34})`
            ctx.fillText(`+${elev}M`, tx + 8, ty + 3)
          }
        }
      }

      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      window.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  )
}
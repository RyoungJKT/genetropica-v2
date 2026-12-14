import * as T from 'three'

// Free rotation, with no polar lock. Events invalidate one frame and share the
// same animation loop as playback, including wheel bursts on a Mac trackpad.
export function orbit(canvas: HTMLCanvasElement, invalidate: () => void) {
  const events = new AbortController()
  const signal = events.signal
  const pointers = new Map<number, T.Vector2>()
  const rotation = new T.Quaternion(),
    step = new T.Quaternion(),
    axis = new T.Vector3()
  const pan = new T.Vector2()
  let zoom = 1
  function home() {
    pan.set(0, 0)
    zoom = 1
  }
  function reset(drug: string) {
    const [pitch, yaw, roll] =
      drug === 'celecoxib' ? [-30, 120, 210] : drug === 'methotrexate' ? [-40, 190, 180] : [-20, 250, 330]
    const rad = Math.PI / 180
    rotation.setFromEuler(new T.Euler(pitch * rad, yaw * rad, roll * rad, 'YXZ')).invert()
    home()
    invalidate()
  }
  function turn(dx: number, dy: number) {
    if (!dx && !dy) return
    axis.set(dy, dx, 0)
    const angle = (Math.PI * axis.length()) / Math.min(canvas.clientWidth, canvas.clientHeight)
    rotation.premultiply(step.setFromAxisAngle(axis.normalize(), angle)).normalize()
    invalidate()
  }
  function scale(by: number) {
    zoom = T.MathUtils.clamp(zoom * by, 0.55, 6)
    invalidate()
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y
      const other = pointers.size > 1 ? Array.from(pointers.values()).find((item) => item !== p) : undefined
      if (other) {
        const before = p.distanceTo(other)
        if (before > 1) scale(Math.hypot(e.clientX - other.x, e.clientY - other.y) / before)
      } else if (e.shiftKey || e.buttons === 2) {
        pan.x += dx
        pan.y += dy
        invalidate()
      } else turn(dx, dy)
      p.set(e.clientX, e.clientY)
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      scale(
        Math.exp(
          -T.MathUtils.clamp(
            e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 0.012 : 0.002),
            -0.36,
            0.36,
          ),
        ),
      )
    },
    { passive: false, signal },
  )
  return {
    rotation,
    pan,
    scale,
    reset,
    turn,
    home,
    get zoom() {
      return zoom
    },
    dispose: () => events.abort(),
  }
}

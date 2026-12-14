import * as T from 'three'
import { framing, residueKey, type Residue, type Ligand } from '../../lib/bindingPose'
import type { Contact } from '../../data/types'
import { backbone, disposeMeshes, drugModel, residueSticks, setMotionGeometry } from './molecules'
import { drawingDensity, motionBudget } from './quality'
import { spaceFill } from './pocket'

export type Mode = 'Pocket' | 'Backbone' | 'Drug'
export interface Options { mode: Mode; hydrogens: boolean; filled: boolean; cutaway: boolean; selected: Contact | null }

export function createScene(canvas: HTMLCanvasElement, scale: HTMLSpanElement, ligand: Ligand, pocket: Residue[], contacts: Contact[]) {
  const frame = framing(ligand, pocket)
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
  camera.position.z = 90
  const pivot = new T.Group()
  const model = new T.Group()
  model.position.copy(frame.origin).negate()
  pivot.quaternion.copy(frame.rotation)
  pivot.add(model)
  scene.add(pivot)

  const key = new T.DirectionalLight('#fff5e5', 2.25)
  key.position.set(-8, 14, 12)
  key.castShadow = true
  const edge = frame.diameter * 0.65 + 2
  Object.assign(key.shadow.camera, { left: -edge, right: edge, top: edge, bottom: -edge, far: 55 })
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.025
  key.shadow.bias = -0.0002
  key.shadow.radius = 3
  const fill = new T.DirectionalLight('#e2f4ff', 0.98)
  fill.position.set(7, 1, 4)
  const rim = new T.DirectionalLight('#fff9d8', 2.7)
  rim.position.set(4, 6, -7)
  scene.add(key, fill, rim, new T.HemisphereLight('#fffdf6', '#9ec7ca', 1.25))

  const drug = drugModel(ligand, false), h = drugModel(ligand, true)
  const surface = spaceFill(pocket, ligand, frame.origin)
  const trace = backbone(pocket)
  const ids = new Set(contacts.map(residueKey))
  const sticks = residueSticks(pocket.filter(r => ids.has(r.id)))
  model.add(drug.group, h.group, surface.mesh, trace, sticks)
  let focus: T.Group | undefined
  let selection = -1
  let mode: Mode = 'Pocket'
  let cutaway = true, filled = false
  let width = 1, height = 1, raf = 0, density = 0
  let moving = false, dirty = false, lastInput = 0, lastPx = 0
  const budget = motionBudget()

  // Orthographic projection keeps the scale independent of depth.
  function draw() {
    const next = drawingDensity(width, height, window.devicePixelRatio, moving, budget.level)
    if (density !== next) {
      renderer.setDrawingBufferSize(width, height, next)
      density = next
    }
    const margin = mode === 'Backbone' ? 1.78 : mode === 'Drug' ? 1.26 : 1.52
    const padding = filled ? (h.group.visible ? 5.2 : 4) : 2.2
    const span = Math.max((frame.size.x + padding) * margin, (frame.size.y + padding + 1.4) * margin * width / height)
    const px = width * camera.zoom / span
    if (px !== lastPx) {
      const step = [0.5, 1, 2, 5, 10, 20].find(n => n * px >= 48) ?? 20
      scale.style.width = step * px + 'px'
      scale.textContent = step + ' Å'
      lastPx = px
    }
    camera.left = -span / 2
    camera.right = span / 2
    camera.top = span / 2 * height / width
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate = !moving
    if (surface.mesh.visible) surface.show(pivot.quaternion, camera, cutaway, selection, h.group.visible)
    renderer.render(scene, camera)
  }
  // Coalesce trackpad, wheel and pointer updates. A short quiet period
  // prevents repeated buffer resizes between events or when the GPU is busy.
  function tick(now: number) {
    raf = 0
    if (moving) {
      if (!dirty && now - lastInput > 145) {
        moving = false
        delete canvas.dataset.moving
        budget.rest()
        setMotionGeometry(model, false)
        dirty = true
      } else {
        budget.sample(now)
        raf = requestAnimationFrame(tick)
      }
    }
    if (dirty) draw()
    dirty = false
  }
  function invalidate() {
    dirty = true
    if (!raf) raf = requestAnimationFrame(tick)
  }
  function interact() {
    if (!moving) {
      moving = true
      canvas.dataset.moving = ""
      setMotionGeometry(model, true)
    }
    lastInput = performance.now()
    invalidate()
  }
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    if (width === w && height === h) return
    width = w
    height = h
    density = 0
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  function update(o: Options) {
    mode = o.mode
    const i = o.selected ? pocket.findIndex(r => r.id === residueKey(o.selected!)) : -1
    if (i !== selection) {
      if (focus) disposeMeshes(focus)
      focus = i >= 0 ? residueSticks([pocket[i]], true) : undefined
      if (focus) {
        model.add(focus)
        setMotionGeometry(focus, moving)
      }
      selection = i
    }
    cutaway = o.cutaway
    surface.mesh.visible = mode === 'Pocket'
    trace.visible = mode === 'Backbone'
    sticks.visible = trace.visible && !focus
    if (focus) focus.visible = trace.visible
    h.group.visible = o.hydrogens
    filled = o.filled
    h.fill(filled)
    drug.fill(filled)
    invalidate()
  }

  function zoom(factor: number) {
    const target = T.MathUtils.clamp(camera.zoom * factor, 0.22, 3.8)
    if (camera.zoom === target) return
    camera.zoom = target
    interact()
  }
  function reset() {
    pivot.quaternion.copy(frame.rotation)
    camera.zoom = 1
    camera.position.set(0, 0, 90)
    invalidate()
  }
  const axis = new T.Vector3(), delta = new T.Quaternion()
  function turn(dx: number, dy: number) {
    if (!dx && !dy) return
    axis.set(dy, dx, 0)
    const angle = 3.15 * axis.length() / Math.min(width, height)
    pivot.quaternion.premultiply(delta.setFromAxisAngle(axis.normalize(), angle)).normalize()
    interact()
  }
  // Free rotation about the drug centre. Render only when the view changes.
  const events = new AbortController()
  const signal = events.signal
  const pointers = new Map<number, T.Vector2>()
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  }, { signal })
  canvas.addEventListener('pointermove', e => {
    const from = pointers.get(e.pointerId)
    if (!from) return
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    const other = pointers.size > 1 ? Array.from(pointers.values()).find(p => p !== from) : undefined
    if (other) {
      const before = from.distanceTo(other)
      if (before > 1) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / before)
    } else if (e.shiftKey || e.buttons === 2) {
      const unit = (camera.right - camera.left) / (camera.zoom * width)
      camera.position.x -= dx * unit
      camera.position.y += dy * unit
      interact()
    } else turn(dx, dy)
    from.set(e.clientX, e.clientY)
  }, { signal })
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    zoom(Math.exp(-T.MathUtils.clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1) * 0.0018, -0.4, 0.4)))
  }, { passive: false, signal })
  canvas.addEventListener('keydown', e => {
    const moves: Record<string, () => void> = {
      ArrowLeft: () => turn(-22, 0), ArrowRight: () => turn(22, 0),
      ArrowUp: () => turn(0, -22), ArrowDown: () => turn(0, 22),
      '+': () => zoom(1.2), '=': () => zoom(1.2), '-': () => zoom(1 / 1.2), Home: reset,
    }
    if (Object.hasOwn(moves, e.key)) { e.preventDefault(); moves[e.key]() }
  }, { signal })
  canvas.addEventListener('dblclick', reset, { signal })
  canvas.addEventListener('webglcontextrestored', invalidate, { signal })
  return { update, reset, zoom, dispose() {
    events.abort()
    delete canvas.dataset.moving
    observer.disconnect()
    cancelAnimationFrame(raf)
    disposeMeshes(model)
    key.shadow.dispose()
    renderer.dispose()
  } }
}

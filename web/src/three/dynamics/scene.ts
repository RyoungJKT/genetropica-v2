import * as T from 'three'
import type { MdSeries } from '../../data/types'
import { frameSpan, nearestFrame, type MdTraj } from '../../lib/mdTraj'
import { drawingDensity, motionBudget } from '../binding/quality'
import { orbit } from './orbit'
import { ribbon } from './ribbon'
import { molecule } from './molecule'

type Hud = {
  scale: HTMLElement
  lens: HTMLElement
  leader: SVGLineElement
  magnification: HTMLElement
}
type Events = {
  frame: (i: number) => void
  done: () => void
  reset: () => void
  toggle: () => void
  lost: (flag: boolean) => void
}

function createModel(traj: MdTraj, series: MdSeries) {
  const protein = ribbon(traj, series)
  const ligand = molecule(traj)
  const group = new T.Group().add(protein.mesh, ligand.group)
  const all = new T.Box3(),
    late = new T.Box3(),
    tmp = new T.Vector3()
  const first = traj.n_contacts.findIndex((c) => c > 0)
  // Two fixed envelopes, covering the whole path and the part after contact.
  // Do not chase individual atoms with the overview camera.
  function fit(rotation: T.Quaternion) {
    group.quaternion.copy(rotation)
    late.makeEmpty()
    for (let i = 0; i < traj.n_residues * 3; i += 3) {
      late.expandByPoint(tmp.fromArray(traj.ca, i).applyQuaternion(rotation))
    }
    const start = Math.max(0, first) * traj.n_ligand_atoms * 3
    for (let i = start; i < traj.lig.length; i += 3)
      late.expandByPoint(tmp.fromArray(traj.lig, i).applyQuaternion(rotation))
    all.copy(late)
    for (let i = 0; i < start; i += 3) all.expandByPoint(tmp.fromArray(traj.lig, i).applyQuaternion(rotation))
  }
  function pose(time: number, frame: number, running: boolean) {
    const span = frameSpan(traj, time)
    protein.setPose(span, frame)
    ligand.setPose(span, frame, running)
  }
  return {
    group,
    ligand,
    protein,
    all,
    late,
    fit,
    pose,
    traj,
    contact: first * traj.dt_ns,
    dispose() {
      protein.dispose()
      ligand.dispose()
      group.removeFromParent()
    },
  }
}

// A single WebGL context serves all three runs and both camera views. Only a
// change to the pose, camera or viewport schedules work while paused.
export function createDynamics(canvas: HTMLCanvasElement, hud: Hud, events: Events) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.autoClear = false
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 600)
  camera.position.z = 300
  const lensCamera = camera.clone()
  lensCamera.layers.set(1)
  const budget = motionBudget()
  let model: ReturnType<typeof createModel> | undefined
  let w = 1,
    h = 1,
    density = 0,
    raf = 0,
    last = 0,
    lastInput = -Infinity
  let running = false,
    visible = false,
    lost = false,
    rate = 1,
    time = 0,
    previousFrame = -1
  let target = 0,
    follow = 0,
    trace = true
  let poseTime = NaN,
    poseRunning = false
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const ctr = new T.Vector3(),
    size = new T.Vector3(),
    drug = new T.Vector3(),
    other = new T.Vector3()
  const mix = T.MathUtils.lerp
  const controls = orbit(canvas, interact)
  function request() {
    if (!raf && model && visible && !document.hidden && !lost) raf = requestAnimationFrame(draw)
  }
  function interact() {
    lastInput = performance.now()
    request()
  }
  function render(now: number) {
    if (!model) return
    const { ligand, group, protein, traj, all, late } = model
    const busy = running || follow !== target || now - lastInput < 150
    if (busy) budget.sample(now)
    else budget.rest()
    const dpr = window.devicePixelRatio || 1
    const ratio = busy
      ? budget.level === 0
        ? Math.min(1.5, dpr, Math.sqrt(1_000_000 / (w * h)))
        : drawingDensity(w, h, dpr, true, budget.level)
      : Math.min(2, dpr, Math.sqrt(2_100_000 / (w * h)))
    if (density !== ratio) {
      renderer.setDrawingBufferSize(w, h, ratio)
      density = ratio
    }
    const frame = nearestFrame(traj, time)
    if (poseTime !== time || poseRunning !== running) {
      model.pose(time, frame, running)
      poseTime = time
      poseRunning = running
    }
    if (frame !== previousFrame) {
      previousFrame = frame
      events.frame(frame)
    }
    if (!group.quaternion.equals(controls.rotation)) model.fit(controls.rotation)
    const u = T.MathUtils.smoothstep(follow, 0, 1)
    const progress = T.MathUtils.smoothstep(time, model.contact, model.contact + 2.5)
    all.getCenter(ctr).lerp(late.getCenter(other), progress)
    all.getSize(size).lerp(late.getSize(other), progress)
    const lensSize = Math.floor(Math.min(w * 0.257, h * 0.51))
    const wide = w >= 560 && w / h > 1.32
    const reserve = wide ? w * 0.3 * (1 - T.MathUtils.smoothstep(controls.zoom, 1, 1.6)) : 0
    const inset = wide && follow === 0 && controls.zoom < 1.1 && controls.pan.length() < 20
    const area = w - reserve
    const fit = Math.min((area - 12) / (size.x + 11), (h - 51) / (size.y + 12))
    const close = Math.min(w / (ligand.radius * 2.96), (h - 40) / (ligand.radius * 2.95))
    const pixels = mix(fit, close, u) * controls.zoom
    const xOffset = -reserve * 0.5 * (1 - u) + controls.pan.x
    const yOffset = 6 * (1 - u) + controls.pan.y
    drug.copy(ligand.centre).applyQuaternion(controls.rotation)
    ctr.z = 0
    ctr.lerp(drug, u)
    group.position.copy(ctr).negate()
    drug.sub(ctr)
    protein.focus.value = u * (ligand.radius + 1.2)
    ligand.trail.visible = trace && u < 0.5
    const left = (-w * 0.5 - xOffset) / pixels,
      top = (h * 0.5 + yOffset) / pixels
    camera.left = left
    camera.right = left + w / pixels
    camera.top = top
    camera.bottom = top - h / pixels
    camera.updateProjectionMatrix()
    renderer.setViewport(0, 0, w, h)
    renderer.clear()
    renderer.render(scene, camera)

    const step = [0.5, 1, 2, 5, 10, 20, 50].find((v) => v * pixels >= 39) ?? 50
    const label = step + ' Å'
    if (hud.scale.textContent !== label) hud.scale.textContent = label
    hud.scale.style.width = (pixels * step).toFixed(2) + 'px'
    hud.lens.hidden = !inset
    hud.leader.style.display = inset ? '' : 'none'
    if (inset) {
      // Magnify the same atom instances with an orthographic camera. Exact
      // magnification is relative to the current scale of the overview.
      const x = Math.round(w * 0.824),
        y = Math.round(h * 0.48)
      const side = 2 * Math.ceil(lensSize * 0.5)
      const margin = ligand.radius * 1.12
      lensCamera.left = drug.x - margin
      lensCamera.right = drug.x + margin
      lensCamera.bottom = drug.y - margin
      lensCamera.top = drug.y + margin
      lensCamera.updateProjectionMatrix()
      renderer.setViewport(x - side / 2, h - y - side / 2, side, side)
      renderer.clearDepth()
      renderer.render(scene, lensCamera)
      hud.lens.style.left = x - side / 2 + 'px'
      hud.lens.style.top = y - side / 2 + 'px'
      hud.lens.style.width = side + 'px'
      const factor = (side / (2 * margin * pixels)).toFixed(1) + '×'
      if (hud.magnification.textContent !== factor) hud.magnification.textContent = factor
      const sx = (drug.x - left) * pixels,
        sy = (top - drug.y) * pixels
      const length = Math.max(1, Math.hypot(x - sx, y - sy)),
        dx = (x - sx) / length,
        dy = (y - sy) / length
      const pad = ligand.radius * pixels * 0.76
      hud.leader.setAttribute('x1', String(sx + dx * pad))
      hud.leader.setAttribute('y1', String(sy + dy * pad))
      hud.leader.setAttribute('x2', String(x - dx * side * 0.5))
      hud.leader.setAttribute('y2', String(y - dy * side * 0.5))
    }
    if (busy) request()
  }
  function draw(now: number) {
    raf = 0
    if (!visible || document.hidden || lost || !model) return
    if (last && now - last < 13 && running) {
      request()
      return
    }
    const dt = last ? Math.min(0.08, Math.max(0, (now - last) / 1000)) : 0
    last = now
    if (running) {
      const end = (model.traj.frames - 1) * model.traj.dt_ns
      time = Math.min(time + dt * rate, end)
      if (time >= end) {
        running = false
        events.done()
      }
    }
    if (follow !== target) {
      const delta = target - follow
      follow =
        reduced.matches || Math.abs(delta) <= dt * 2.65 ? target : follow + Math.sign(delta) * dt * 2.65
    }
    render(now)
    if (!raf) last = 0
  }
  function suspend() {
    cancelAnimationFrame(raf)
    raf = 0
    last = 0
    budget.rest()
    request()
  }
  const observed = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    suspend()
  })
  observed.observe(canvas)
  const resize = new ResizeObserver(() => {
    w = Math.max(1, canvas.clientWidth)
    h = Math.max(1, canvas.clientHeight)
    density = 0
    request()
  })
  resize.observe(canvas)
  const listeners = new AbortController()
  const signal = listeners.signal
  document.addEventListener('visibilitychange', suspend, { signal })
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      suspend()
      events.lost(true)
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      poseTime = NaN
      density = 0
      events.lost(false)
      request()
    },
    { signal },
  )
  canvas.addEventListener('dblclick', events.reset, { signal })
  canvas.addEventListener(
    'keydown',
    (e) => {
      const keys: Record<string, () => void> = {
        ArrowLeft: () => controls.turn(-20, 0),
        ArrowRight: () => controls.turn(20, 0),
        ArrowUp: () => controls.turn(0, -20),
        ArrowDown: () => controls.turn(0, 20),
        '+': () => controls.scale(1.2),
        '=': () => controls.scale(1.2),
        '-': () => controls.scale(1 / 1.2),
        Home: events.reset,
        ' ': events.toggle,
      }
      if (Object.hasOwn(keys, e.key)) {
        e.preventDefault()
        keys[e.key]()
      }
    },
    { signal },
  )

  function seek(i: number) {
    if (!model) return
    time = T.MathUtils.clamp(i, 0, model.traj.frames - 1) * model.traj.dt_ns
    last = 0
    request()
  }
  function load(traj: MdTraj, series: MdSeries, frame: number) {
    model?.dispose()
    model = createModel(traj, series)
    scene.add(model.group)
    poseTime = NaN
    previousFrame = -1
    controls.reset(traj.drug)
    model.fit(controls.rotation)
    seek(frame)
  }
  return {
    load,
    seek,
    unload() {
      model?.dispose()
      model = undefined
      suspend()
    },
    play(on: boolean) {
      running = on
      if (!running && model) seek(nearestFrame(model.traj, time))
      last = 0
      request()
    },
    rate(factor: number) {
      rate = factor
    },
    follow(enabled: boolean) {
      target = Number(enabled)
      controls.home()
      request()
    },
    path(enabled: boolean) {
      trace = enabled
      request()
    },
    zoom: controls.scale,
    reset() {
      if (model) controls.reset(model.traj.drug)
    },
    dispose() {
      listeners.abort()
      cancelAnimationFrame(raf)
      observed.disconnect()
      resize.disconnect()
      controls.dispose()
      model?.dispose()
      renderer.dispose()
    },
  }
}
export type DynamicsScene = ReturnType<typeof createDynamics>

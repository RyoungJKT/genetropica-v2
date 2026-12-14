import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { useMd, useMdTraj } from '../../data/api'
import { useT } from '../../i18n'
import { createDynamics, type DynamicsScene } from '../../three/dynamics/scene'
import { Readout } from './Readout'

const drugs = {
  celecoxib: ['Celecoxib', '#1859ad'],
  methotrexate: ['Methotrexate', '#00867f'],
  dasabuvir: ['Dasabuvir', '#c75925'],
}
type Drug = keyof typeof drugs
const icons = {
  minus: 'M4 12h16',
  plus: 'M4 12h16M12 4v16',
  reset: 'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  path: 'M3 17C4 6 14 20 14 11S20 4 21 4 M3 15a2 2 0 1 0 .01 4 2 2 0 0 0-.01-4',
  back: 'M5 5v14 M19 5l-11 7 11 7z',
  next: 'M19 5v14 M5 5l11 7-11 7z',
  play: 'M7 4.5l12 7.5L7 19.5z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  exit: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
}
function Tool({
  icon,
  label,
  act,
  disabled,
  active,
}: {
  icon: keyof typeof icons
  label: string
  act: () => void
  disabled?: boolean
  active?: boolean
}) {
  const filled = icon === 'play' || icon === 'pause'
  return (
    <button
      type="button"
      className={'md-tool md-' + icon}
      title={label}
      aria-label={label}
      onClick={act}
      disabled={disabled}
      aria-pressed={active}
    >
      <svg
        viewBox="0 0 24 24"
        width={20}
        height={20}
        stroke={filled ? 'none' : 'currentColor'}
        fill={filled ? 'currentColor' : 'none'}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={icons[icon]} />
      </svg>
    </button>
  )
}

function initialMotion() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
export function MdAnimator({ onProgress }: { onProgress: (fraction: number) => void }) {
  const { t } = useT()
  const md = useMd()
  const [drug, setDrug] = useState<Drug>('celecoxib')
  const run = useMdTraj(drug)
  const data = run.data
  const series = md.data?.series[drug]
  const last = (data?.frames ?? 201) - 1,
    dt = data?.dt_ns ?? 0.25
  const [playing, setPlaying] = useState(initialMotion)
  const [frame, setFrame] = useState(() => (initialMotion() ? 0 : 100))
  const [speed, setSpeed] = useState(1)
  const [follow, setFollow] = useState(false)
  const [path, setPath] = useState(true)
  const [full, setFull] = useState(false)
  const [lost, setLost] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const scale = useRef<HTMLSpanElement>(null),
    lens = useRef<HTMLButtonElement>(null)
  const leader = useRef<SVGLineElement>(null),
    magnification = useRef<HTMLElement>(null)
  const scene = useRef<DynamicsScene | null>(null)
  const ready = !!(series && data)
  const failed = md.isError || run.isError
  const at = (frame * dt).toFixed(2)
  function move(index: number) {
    const next = Math.min(last, Math.max(0, index))
    setPlaying(false)
    setFrame(next)
    onProgress(next / last)
    scene.current?.play(false)
    scene.current?.seek(next)
  }
  function toggle() {
    if (!ready || lost) return
    if (!playing && frame === last) move(0)
    setPlaying(!playing)
  }
  function reset() {
    setFollow(false)
    scene.current?.reset()
  }
  const resetFromCanvas = useEffectEvent(reset)
  const toggleFromCanvas = useEffectEvent(toggle)
  const showFrame = useEffectEvent((i: number) => {
    setFrame(i)
    onProgress(i / last)
  })
  const resumeFrame = useEffectEvent(() => frame)
  useEffect(() => {
    if (!canvas.current || !scale.current || !lens.current || !leader.current || !magnification.current)
      return
    try {
      scene.current = createDynamics(
        canvas.current,
        {
          scale: scale.current,
          lens: lens.current,
          leader: leader.current,
          magnification: magnification.current,
        },
        {
          frame: (i) => showFrame(i),
          done: () => setPlaying(false),
          lost: setLost,
          reset: () => resetFromCanvas(),
          toggle: () => toggleFromCanvas(),
        },
      )
    } catch {
      const id = requestAnimationFrame(() => setLost(true))
      return () => cancelAnimationFrame(id)
    }
    return () => {
      scene.current?.dispose()
      scene.current = null
    }
  }, [attempt])
  useEffect(() => {
    if (!data || !series) return
    scene.current?.load(data, series, resumeFrame())
    return () => scene.current?.unload()
  }, [data, series, attempt])
  useEffect(() => scene.current?.play(playing), [playing, attempt])
  useEffect(() => scene.current?.rate(speed), [speed, attempt])
  useEffect(() => scene.current?.follow(follow), [follow, attempt])
  useEffect(() => scene.current?.path(path), [path, attempt])
  useEffect(() => {
    function change() {
      setFull(document.fullscreenElement === stage.current)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.fullscreenElement) setFull(false)
    }
    document.addEventListener('fullscreenchange', change)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  async function expand() {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen()
      setFull(false)
    } else {
      if (document.fullscreenEnabled && stage.current?.requestFullscreen) {
        try {
          await stage.current.requestFullscreen()
          return
        } catch {
          /* Use the available viewport in embedded browsers. */
        }
      }
      setFull(true)
    }
  }

  return (
    <div className="trajectory" style={{ '--run': drugs[drug][1] } as CSSProperties}>
      <div className="trajectory-view">
        <div className="trajectory-options">
          {(Object.keys(drugs) as Drug[]).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={drug === d}
              onClick={() => {
                if (d === drug) return
                setDrug(d)
                setFollow(false)
                if (playing) {
                  setFrame(0)
                  onProgress(0)
                }
              }}
            >
              <i style={{ background: drugs[d][1] }} />
              {drugs[d][0]}
            </button>
          ))}
          <span>NS5 · 5CCV</span>
        </div>
        <div className="md-stage" data-full={full || undefined} ref={stage}>
          <div className="md-viewport" data-pending={!ready || lost || undefined}>
            <canvas
              key={attempt}
              ref={canvas}
              tabIndex={0}
              role="img"
              aria-label={
                drugs[drug][0] +
                ' · NS5. ' +
                t(
                  '3D model. Drag or use arrow keys to rotate. Use plus and minus to zoom. Home resets the view.',
                )
              }
            />
            <svg className="md-leader" width="100%" height="100%" aria-hidden="true">
              <line ref={leader} />
            </svg>
            <button
              type="button"
              className="md-lens"
              ref={lens}
              title={t('Follow drug')}
              aria-label={t('Follow drug') + ' · ' + drugs[drug][0]}
              onClick={() => setFollow(true)}
            >
              <span>
                {drugs[drug][0]} <b ref={magnification} />
              </span>
            </button>
            <span className="md-scale" ref={scale} />
            {full && data && (
              <div className="md-full-data">
                <b>{drugs[drug][0]}</b>
                <span>
                  {t('Minimum distance')} {data.min_dist[frame].toFixed(2)} Å
                </span>
                <span>
                  {t('H-bonds')} {data.hbonds[frame].length}
                </span>
              </div>
            )}
            <div className="md-views">
              <button
                type="button"
                aria-pressed={!follow}
                onClick={() => {
                  if (!follow) reset()
                  setFollow(false)
                }}
              >
                {t('Overview')}
              </button>
              <button type="button" aria-pressed={follow} onClick={() => setFollow(true)}>
                {t('Follow drug')}
              </button>
            </div>
            <div className="md-tools">
              {!follow && (
                <Tool icon="path" active={path} label={t('Show recent path')} act={() => setPath(!path)} />
              )}
              <Tool icon="minus" label={t('Zoom out')} act={() => scene.current?.zoom(1 / 1.25)} />
              <Tool icon="plus" label={t('Zoom in')} act={() => scene.current?.zoom(1.25)} />
              <Tool icon="reset" label={t('Reset view')} act={reset} />
            </div>
            <span className="md-hint">
              {follow ? t('Cutaway view') : t('Drag to rotate · Scroll or pinch to zoom')}
            </span>
            {(!ready || lost) && (
              <div className="md-status" role="status">
                {lost
                  ? t('This device could not display the 3D model. Check that WebGL is enabled.')
                  : failed
                    ? t('Could not load the trajectory.')
                    : t('Loading simulation...')}
                {(failed || lost) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (lost) {
                        setLost(false)
                        setAttempt((n) => n + 1)
                      }
                      if (run.isError) void run.refetch()
                      if (md.isError) void md.refetch()
                    }}
                  >
                    {t('Retry')}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="md-transport">
            <div className="md-playback">
              <Tool
                icon="back"
                label={t('Previous frame')}
                disabled={!ready || frame === 0}
                act={() => move(frame - 1)}
              />
              <Tool
                icon={playing ? 'pause' : 'play'}
                label={playing ? t('Pause') : frame === last ? t('Replay') : t('Play')}
                act={toggle}
                disabled={!ready || lost}
              />
              <Tool
                icon="next"
                label={t('Next frame')}
                disabled={!ready || frame === last}
                act={() => move(frame + 1)}
              />
            </div>
            <span className="md-clock">
              {at}
              <span> / {last * dt}</span> ns
            </span>
            <input
              className="md-timeline"
              type="range"
              min={0}
              max={last * dt}
              step={dt}
              value={frame * dt}
              style={{ '--progress': (frame * 100) / last + '%' } as CSSProperties}
              disabled={!ready}
              aria-label={t('Scrub simulation time')}
              aria-valuetext={at + ' ns'}
              onChange={(e) => move(Math.round(+e.target.value / dt))}
            />
            <label className="md-speed" title={t('Playback speed')}>
              <select
                aria-label={t('Playback speed')}
                value={speed}
                onChange={(e) => setSpeed(+e.target.value)}
              >
                {[0.25, 0.5, 1, 2, 4].map((x) => (
                  <option key={x} value={x}>
                    {x}×
                  </option>
                ))}
              </select>
            </label>
            <Tool
              icon={full ? 'exit' : 'full'}
              label={t(full ? 'Exit full screen' : 'Full screen')}
              act={expand}
            />
          </div>
        </div>
        <div className="md-key">
          <span>
            <i />
            NS5
          </span>
          <span>
            <i />
            {t('Drug')}
          </span>
          <span>
            <i />
            {t('Contact residue')}
          </span>
          <span>
            <i />
            {t('H-bonds on pause')}
          </span>
        </div>
        <details>
          <summary>{t('How to read the model')}</summary>
          <p>
            {t(
              'The blue ribbon follows 849 recorded backbone positions in dengue NS5 (5CCV, chain A). Helices and arrows use the starting structure. Lighter shades indicate greater motion within this run. Orange marks residues in contact.',
            )}
          </p>
          <p>
            {t(
              'The inset magnifies the same drug. Carbon is gold, oxygen red, nitrogen blue, sulfur yellow and fluorine green. Hydrogen atoms and water are hidden. Follow drug cuts away foreground ribbon to reveal the molecule.',
            )}
          </p>
          <p>
            {t(
              'Each run contains 201 snapshots, 0.25 ns apart. Playback smooths the motion between them. The clock and measurements use the nearest snapshot. Pause to see the saved coordinates and any recorded hydrogen bonds in pink.',
            )}
          </p>
          <p>
            {t(
              'The distance and contact counts include hidden atoms. First contact is the earliest snapshot with at least one atom pair within 4.5 Å. A single contact can be brief.',
            )}
          </p>
          <p>
            {t(
              'At 1×, one second plays one nanosecond. The trail connects the last three nanoseconds of saved drug positions. A break means the display switched to another copy of the repeating simulation box.',
            )}
          </p>
        </details>
      </div>
      {data && <Readout data={data} frame={frame} seek={move} />}
    </div>
  )
}

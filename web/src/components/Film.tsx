import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { Icon } from './Journal'
import wide from '../posters/opening.avif?inline'
import compact from '../posters/opening-mobile.avif?inline'

const media = import.meta.env.BASE_URL + 'film/'
// The build includes the covers in the HTML. Reuse those sources at hydration
// so the client bundle never carries a second copy of either image.
const covers = import.meta.env.SSR || import.meta.env.DEV
  ? { wide, compact }
  : {
      wide: document.querySelector<HTMLSourceElement>('#wide-cover')?.srcset,
      compact: document.querySelector<HTMLSourceElement>('#compact-cover')?.srcset,
    }

const movie = media + 'fifty-nanoseconds.mp4'
const chapters = [
  { start: 0, en: 'The question', id: 'Pertanyaan riset', image: 'earth' },
  { start: 22.4, en: 'Molecular docking', id: 'Docking molekuler', image: 'docking' },
  { start: 51.967, en: 'Molecular dynamics', id: 'Dinamika molekuler', image: 'motion' },
  { start: 82.067, en: 'Simulation replay', id: 'Rekaman simulasi', image: 'replay' },
]
function timer(time: number) {
  const seconds = Math.floor(time + 0.05)
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

function Play({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" fill="currentColor" aria-hidden="true">
      <path d="M5 3.7a1.2 1.2 0 011.85-1L19.1 10a1.2 1.2 0 010 2L6.85 19.3A1.2 1.2 0 015 18.3Z" />
    </svg>
  )
}

function Pause() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="currentColor">
      <rect x="4.6" y="3.4" width="2.7" height="11.2" rx=".45" />
      <rect x="10.7" y="3.4" width="2.7" height="11.2" rx=".45" />
    </svg>
  )
}

const duration = 120
// Keep the controls below the picture so they never obscure the open captions.
function FilmControls({
  clock,
  volume,
  muted,
  sound,
  adjustVolume,
  playing,
  toggle,
  expand,
  expanded,
  seek,
}: {
  clock: number
  volume: number
  muted: boolean
  sound: () => void
  adjustVolume: (value: number) => void
  playing: boolean
  toggle: () => void
  expand: () => void
  expanded: boolean
  seek: (seconds: number) => void
}) {
  const { loc } = useT()
  const id = loc === 'id'
  const playLabel = playing ? (id ? 'Jeda film' : 'Pause film') : id ? 'Putar film' : 'Play film'
  const soundLabel = muted ? (id ? 'Nyalakan musik' : 'Unmute music') : id ? 'Bisukan musik' : 'Mute music'
  const downloadLabel = id ? 'Unduh film' : 'Download film'
  const screenLabel = expanded
    ? id
      ? 'Kembali ke pemutar'
      : 'Exit full screen'
    : id
      ? 'Layar penuh'
      : 'Full screen'
  const elapsed = timer(Math.floor(clock))
  return (
    <div className="film-controls" role="group" aria-label={id ? 'Kontrol film' : 'Playback controls'}>
      <button className="toggle-play" type="button" onClick={toggle} title={playLabel} aria-label={playLabel}>
        {playing ? <Pause /> : <Play size={16} />}
      </button>
      <span className="elapsed">{elapsed}</span>
      <input
        type="range"
        className="seek-film"
        min="0"
        max={duration}
        step="0.25"
        aria-label={id ? 'Waktu pemutaran' : 'Seek film'}
        aria-valuetext={elapsed}
        style={{ '--fill': (clock / duration) * 100 + '%' } as React.CSSProperties}
        value={clock}
        onChange={(e) => seek(Number(e.currentTarget.value))}
      />
      <span className="duration">{timer(duration)}</span>
      <button type="button" className="sound" onClick={sound} title={soundLabel} aria-label={soundLabel}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          fill="none"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M3 9h4l5-4v14l-5-4H3Z" />
          <path d={muted ? 'm16 10 5 5m0-5-5 5' : 'M16 9a4.6 4.6 0 0 1 0 6m3-9a9 9 0 0 1 0 12'} />
        </svg>
      </button>
      <input
        className="volume"
        type="range"
        min="0"
        max="1"
        step=".05"
        aria-label={id ? 'Volume musik' : 'Music volume'}
        aria-valuetext={Math.round((muted ? 0 : volume) * 100) + '%'}
        value={muted ? 0 : volume}
        style={{ '--fill': (muted ? 0 : volume) * 100 + '%' } as React.CSSProperties}
        onChange={(e) => adjustVolume(Number(e.currentTarget.value))}
      />
      <a
        className="download-film"
        href={movie}
        download="GeneTropica-Fifty-Nanoseconds.mp4"
        title={downloadLabel + ' · MP4 · 27 MB'}
        aria-label={downloadLabel}
      >
        <Icon name="download" size={19} />
      </a>
      <button
        type="button"
        className="enlarge-film"
        title={screenLabel}
        aria-label={screenLabel}
        onClick={expand}
      >
        {expanded ? (
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
            aria-hidden
          >
            <path d="M1 7h6V1m6 0v6h6M1 13h6v6m6 0v-6h6" />
          </svg>
        ) : (
          <Icon name="expand" size={19} />
        )}
      </button>
    </div>
  )
}

const compactScreen = '(max-width: 760px), (pointer: coarse)'

function playOverture(video: HTMLVideoElement) {
  // Both encodes have the same framing. Keep one source across rotations.
  video.muted = true
  if (!video.hasAttribute('src')) {
    video.src = media + (window.matchMedia(compactScreen).matches ? 'overture-mobile.mp4' : 'overture.mp4')
  }
  // If autoplay is blocked, the cover and play button remain available.
  void video.play().catch(() => {})
}

function Overture({ blocked }: { blocked: boolean }) {
  const bg = useRef<HTMLVideoElement>(null)
  const [running, setRunning] = useState(false)
  const preference = useRef<boolean | null>(null)
  const { loc } = useT()
  const label = running
    ? loc === 'id'
      ? 'Jeda animasi'
      : 'Pause animation'
    : loc === 'id'
      ? 'Putar animasi'
      : 'Play animation'
  useEffect(() => {
    const video = bg.current!
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const compact = window.matchMedia(compactScreen)
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string; downlink?: number }
    }).connection
    // The phone loop needs about 0.33 Mbit/s, compared with 1 Mbit/s on desktop.
    const limited =
      connection?.saveData ||
      ['slow-2g', '2g'].includes(connection?.effectiveType ?? '') ||
      (connection?.effectiveType === '3g' && (connection.downlink ?? 0) < (compact.matches ? 0.5 : 1.5))
    let visible = false
    // Fetch the silent loop only after the first screen is ready. A deliberate
    // press of the motion control always takes priority over automatic playback.
    let ready = document.readyState === 'complete'
    function sync() {
      const enabled = preference.current ?? (ready && !reduced.matches && !limited)
      if (!enabled || !visible || blocked || document.hidden) {
        video.pause()
        return
      }
      if (video.paused) playOverture(video)
    }
    function loaded() {
      ready = true
      sync()
    }
    if (!ready) window.addEventListener('load', loaded, { once: true })
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.16
        sync()
      },
      { threshold: 0.16 },
    )
    // The video itself extends beyond the visible crop on a phone.
    observer.observe(video.parentElement!)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      window.removeEventListener('load', loaded)
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [blocked])

  function toggleMotion() {
    const video = bg.current!
    preference.current = !running
    // Call play within the tap so Safari can honor the user's gesture.
    if (running) video.pause()
    else playOverture(video)
  }
  return (
    <>
      <div className="film-art" aria-hidden="true">
        <picture>
          <source id="compact-cover" media="(max-width: 760px)" type="image/avif" srcSet={covers.compact} />
          <source media="(max-width: 760px)" srcSet={media + 'overture-mobile.webp'} />
          <source id="wide-cover" type="image/avif" srcSet={covers.wide} />
          <img src={media + 'overture.webp'} fetchPriority="high" width="1728" height="1080" alt="" />
        </picture>
        <video
          ref={bg}
          muted
          playsInline
          loop
          preload="none"
          tabIndex={-1}
          onPlaying={(e) => {
            e.currentTarget.dataset.ready = 'true'
            setRunning(true)
          }}
          onPause={() => setRunning(false)}
        />
      </div>
      <button
        className="motion-control"
        type="button"
        title={label}
        aria-label={label}
        onClick={toggleMotion}
      >
        {running ? (
          <Pause />
        ) : (
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            aria-hidden
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.65"
          >
            <path d="M20.5 9a9 9 0 0 0-15-3l-2 2m0-4.8V8h4.8M3.5 15a9 9 0 0 0 15 3l2-2m0 4.8V16h-4.8" />
          </svg>
        )}
      </button>
    </>
  )
}

function Chapters({ play }: { play: (start: number) => void }) {
  const { loc } = useT()
  return (
    <div className="film-chapters" role="group" aria-label={loc === 'id' ? 'Bab film' : 'Film chapters'}>
      {chapters.map((ch) => (
        <button key={ch.image} type="button" className="chapter-link" onClick={() => play(ch.start)}>
          <span className="chapter-image">
            <img
              src={media + ch.image + '.webp'}
              width={336}
              height={224}
              fetchPriority="low"
              loading="lazy"
              alt=""
            />
            <span>
              <Play size={16} />
            </span>
          </span>
          <span className="chapter-name">
            <time>{timer(ch.start)}</time>
            <span>{ch[loc]}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

export function Film() {
  const { loc } = useT()
  const id = loc === 'id'
  const dialog = useRef<HTMLDialogElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    function resize() {
      setExpanded(document.fullscreenElement === stage.current)
    }
    document.addEventListener('fullscreenchange', resize)
    return () => document.removeEventListener('fullscreenchange', resize)
  }, [])
  async function expand() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen()
      setExpanded(false)
      return
    }
    try {
      if (document.fullscreenEnabled && stage.current?.requestFullscreen) {
        await stage.current.requestFullscreen()
        return
      }
    } catch {
      /* Embedded browsers may limit fullscreen to the viewport. */
    }
    setExpanded(true)
  }
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  function adjustVolume(value: number) {
    const v = player.current!
    v.volume = value
    v.muted = false
  }
  function sound() {
    const v = player.current!
    if (!v.volume) v.volume = 1
    v.muted = !muted
  }
  const pending = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [clock, setClock] = useState(0)
  const [failed, setFailed] = useState(false)
  const title = id ? 'Lima Puluh Nanodetik' : 'Fifty Nanoseconds'
  function setPosition(video: HTMLVideoElement) {
    if (pending.current !== null && video.readyState >= 1) {
      video.currentTime = pending.current
      pending.current = null
    }
  }
  function play(start = 0) {
    const video = player.current!
    if (!dialog.current?.open) {
      dialog.current?.showModal()
      setOpen(true)
    }
    setFailed(false)
    pending.current = start
    setClock(start)
    if (!video.hasAttribute('src') || video.error) video.src = movie
    setPosition(video)
    void video.play().catch((e: DOMException) => {
      if (e.name === 'NotSupportedError') setFailed(true)
    })
  }
  function seek(seconds: number) {
    pending.current = seconds
    setClock(seconds)
    setPosition(player.current!)
  }
  function toggle() {
    const video = player.current!
    if (video.paused) play(video.ended ? 0 : video.currentTime)
    else video.pause()
  }
  function stop() {
    if (dialog.current?.open) return
    if (document.fullscreenElement === stage.current) void document.exitFullscreen()
    setExpanded(false)
    pending.current = null
    // Pausing alone leaves a large stream competing with the next page.
    const video = player.current
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    setPlaying(false)
    setOpen(false)
  }
  return (
    <>
      <section className="cinema" id="hero" aria-labelledby="film-heading">
        <div className="wrap film-lead">
          <div className="film-copy">
            <div className="film-label">
              <span>{id ? 'Riset alih fungsi obat' : 'Drug repurposing research'}</span>{' '}
              <span className="film-byline">
                {id ? 'oleh' : 'by'}{' '}
                <a href="https://www.russellyoung.id" target="_blank" rel="noopener">
                  Russell Young
                </a>
              </span>
            </div>
            <h1 id="film-heading">
              {id ? 'Lima Puluh' : 'Fifty'} <em>{id ? 'Nanodetik' : 'Nanoseconds'}</em>
            </h1>
            <p>
              {id
                ? 'Bisakah obat yang telah disetujui untuk satu penyakit membantu melawan penyakit tropis seperti dengue?'
                : 'Could a medicine approved for one illness help fight a tropical disease like dengue?'}
            </p>
            <div className="film-actions">
              <a
                className="watch"
                href={movie}
                aria-haspopup="dialog"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  play()
                }}
              >
                <Play />
                {id ? 'Tonton film' : 'Watch film'}
                <span>02:00</span>
              </a>
              <a className="read-study" href="#problem">
                {id ? 'Baca studi' : 'Read the study'} <Icon name="down" size={18} />
              </a>
            </div>
          </div>
        </div>
        <div className="wrap chapter-strip">
          <Chapters play={play} />
        </div>
        {/* Lay out the entire title and controls before streaming the cover images. */}
        <Overture blocked={open} />
      </section>
      <dialog
        aria-label={title}
        className="screening"
        data-expanded={expanded || undefined}
        ref={dialog}
        onClose={stop}
        onCancel={(e) => {
          if (expanded) {
            e.preventDefault()
            void expand()
          }
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <div className="screening-title">
          <h2>{title}</h2>
          <button
            type="button"
            className="exit-film"
            aria-label={id ? 'Tutup film' : 'Close film'}
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="screening-player" ref={stage}>
          <video
            aria-label={title}
            ref={player}
            preload="none"
            playsInline
            onVolumeChange={(e) => {
              const v = e.currentTarget
              setMuted(v.muted || v.volume === 0)
              setVolume(v.volume)
            }}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onClick={toggle}
            onLoadedMetadata={(e) => setPosition(e.currentTarget)}
            onTimeUpdate={(e) => setClock(e.currentTarget.currentTime)}
            onError={(event) => {
              if (event.currentTarget.hasAttribute('src')) setFailed(true)
            }}
            poster={open ? media + 'poster.webp' : undefined}
            width={960}
            height={720}
          />
          <FilmControls
            {...{ clock, volume, muted, sound, adjustVolume, playing, toggle, expand, expanded, seek }}
          />
          {failed && (
            <p role="alert">
              {id ? 'Film tidak bisa diputar.' : 'Playback is unavailable.'}{' '}
              <a href={movie} download>
                {id ? 'Unduh film' : 'Download film'}
              </a>
            </p>
          )}
        </div>
      </dialog>
    </>
  )
}

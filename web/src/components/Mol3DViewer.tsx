import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Contact } from '../data/types'
import { useT } from '../i18n'
import { readLigand, readPocket } from '../lib/bindingPose'
import { createScene, type Mode } from '../three/binding/scene'
import { ELEMENTS } from '../three/binding/molecules'

const paths = {
  Pocket: 'M11 4a4 4 0 1 0 .01 0 M6.5 12a4 4 0 1 0 .01 0 M16 12a4 4 0 1 0 .01 0',
  Backbone: 'M3 19C2 10 20 3 20 8S4 20 4 14 19 2 19 4M6 20c5 0 12-4 14-8',
  Drug: 'M5 12a2.8 2.8 0 1 0 .01 0M13 4a2.8 2.8 0 1 0 .01 0M19 14a2.8 2.8 0 1 0 .01 0M7 13l4-4m3.4.2 3 5.2',
  reset: 'M3.5 11A8.5 8.5 0 1 1 6 18M3.5 4.5V11H10',
  expand: 'M3.5 9V3.5H9M15 3.5h5.5V9M20.5 15v5.5H15M9 20.5H3.5V15',
  shrink: 'M3.5 9H9V3.5M15 3.5V9h5.5M20.5 15H15v5.5M9 20.5V15H3.5',
  plus: 'M5 12h14m-7-7v14', minus: 'M5 12h14', close: 'M6 6l12 12M6 18L18 6',
}
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}
const names: Record<string, string> = {
  C: 'Drug carbon', N: 'Nitrogen', O: 'Oxygen', S: 'Sulfur', H: 'Hydrogen',
  P: 'Phosphorus', F: 'Fluorine', Cl: 'Chlorine', Br: 'Bromine',
}
async function load<T,>(url: string, signal: AbortSignal, parse: (text: string) => T) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error('File unavailable')
  return parse(await response.text())
}

interface Props {
  receptorUrl: string
  ligandUrl: string
  contacts: Contact[]
  selected: Contact | null
  onClear: () => void
  mode: Mode
  setMode: (mode: Mode) => void
}

export function Mol3DViewer({ receptorUrl, ligandUrl, contacts, selected, onClear, mode, setMode }: Props) {
  const { t } = useT()
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = useRef<HTMLSpanElement>(null)
  const scene = useRef<ReturnType<typeof createScene> | null>(null)
  const [hydrogens, setHydrogens] = useState(false)
  const [filled, setFilled] = useState(false)
  const [cutaway, setCutaway] = useState(true)
  const [expanded, setExpanded] = useState(false)
  const [failed, setFailed] = useState(false)

  const pocket = useQuery({ queryKey: ['pocket', receptorUrl], queryFn: ({ signal }) => load(receptorUrl, signal, readPocket), retry: 1 })
  const drug = useQuery({ queryKey: ['ligand', ligandUrl], queryFn: ({ signal }) => load(ligandUrl, signal, readLigand), retry: 1 })
  const error = pocket.isError || drug.isError
  const ready = !!pocket.data && !!drug.data
  useEffect(() => {
    if (!pocket.data || !drug.data || !canvas.current || !scale.current) return
    try {
      scene.current = createScene(canvas.current, scale.current, drug.data, pocket.data, contacts)
    } catch (err) {
      console.error(err)
      queueMicrotask(() => setFailed(true))
    }
    return () => { scene.current?.dispose(); scene.current = null }
  }, [pocket.data, drug.data, contacts])
  useEffect(() => {
    scene.current?.update({ mode, hydrogens, filled, cutaway, selected })
  }, [mode, hydrogens, filled, cutaway, selected, pocket.data, drug.data, contacts])

  useEffect(() => {
    const sync = () => setExpanded(document.fullscreenElement === host.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  function expand() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (expanded) setExpanded(false)
    else if (host.current?.requestFullscreen) void host.current.requestFullscreen().catch(() => setExpanded(true))
    else setExpanded(v => !v)
  }
  const legend = new Set(drug.data?.atoms.map(a => a.element))
  if (!hydrogens) legend.delete('H')
  const label = expanded ? t('Exit full screen') : t('Full screen')
  return (
    <div className={'molecule-view' + (expanded ? ' expanded' : '')} ref={host}
      onKeyDown={e => { if (e.key === 'Escape' && !document.fullscreenElement) setExpanded(false) }}>
      <div className="molecule-stage">
        <canvas ref={canvas} tabIndex={0} aria-label={t('3D model. Drag or use arrow keys to rotate. Use plus and minus to zoom. Home resets the view.')} />
        {failed || error || !ready ? (
          <div className="molecule-status" role="status">
            {failed ? t('This device could not display the 3D model. Check that WebGL is enabled.') :
              error ? <>{t('Could not load the model.')} <button onClick={() => {
                if (pocket.isError) void pocket.refetch()
                if (drug.isError) void drug.refetch()
              }}>{t('Retry')}</button></> : t('Loading pose...')}
          </div>
        ) : <>
          <div className="molecule-modes glass" role="group" aria-label={t('Model view')}>
            {(['Pocket', 'Backbone', 'Drug'] as const).map(key =>
              <button key={key} aria-pressed={mode === key} onClick={() => { setMode(key); if (key === 'Drug') onClear() }}>
                <Icon name={key} />{t(key)}
              </button>)}
          </div>
          <div className="molecule-tools glass">
            <button title={t('Reset view')} aria-label={t('Reset view')} onClick={() => { scene.current?.reset(); onClear(); setCutaway(true) }}><Icon name="reset" /></button>
            <button title={label} aria-label={label} onClick={expand}><Icon name={expanded ? 'shrink' : 'expand'} /></button>
          </div>
          <div className="molecule-zoom glass">
            <button title={t('Zoom in')} aria-label={t('Zoom in')} onClick={() => scene.current?.zoom(1.25)}><Icon name="plus" /></button>
            <button title={t('Zoom out')} aria-label={t('Zoom out')} onClick={() => scene.current?.zoom(0.8)}><Icon name="minus" /></button>
          </div>
          <span ref={scale} className="molecule-scale" />
          {selected ? <button className="molecule-active glass" onClick={onClear} aria-label={t('Clear selection')}>
            <i />{selected.res} {selected.num} · {t('chain')} {selected.chain} · {selected.dist.toFixed(2)} Å <Icon name="close" />
          </button> : <span className="molecule-hint">{t('Drag to rotate · Scroll or pinch to zoom')}</span>}
        </>}
      </div>
      {ready && !failed && <div className="molecule-caption">
        <div className="molecule-key">
          {mode !== 'Drug' && <span><i style={{ background: '#44927f' }} />{t('Protein')}</span>}
          {Object.keys(names).filter(k => legend.has(k)).map(k =>
            <span key={k} title={t(names[k])}><i style={{ background: ELEMENTS[k] }} />{k === 'C' ? t(names[k]) : k}</span>)}
        </div>
        <div className="molecule-switches">
          {mode === 'Pocket' && <label><input type="checkbox" checked={cutaway} onChange={e => setCutaway(e.target.checked)} />{t('Cutaway')}</label>}
          <label><input type="checkbox" checked={filled} onChange={e => setFilled(e.target.checked)} />{t('Space-fill drug')}</label>
          <label><input type="checkbox" checked={hydrogens} onChange={e => setHydrogens(e.target.checked)} />{t('Drug hydrogens')}</label>
        </div>
      </div>}
    </div>
  )
}

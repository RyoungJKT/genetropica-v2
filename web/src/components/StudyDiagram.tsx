import { useT } from '../i18n'

// The miniature trajectory uses the same time points as the full Figure 3.
export function StudyDiagram({ trace }: { trace: number[][] }) {
  const { loc } = useT()
  const id = loc === 'id'
  return (
    <div className="study-diagram">
      <div>
        <svg
          viewBox="0 0 90 74"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M13 32 31 21 50 32v21L31 64 13 53ZM50 32l18-11 14 8M68 21V6M13 32l-9-6M50 53l17 10" />
          <path d="M18 35v15m13 8 13-8M31 27l13 8" />
          <g fill="white">
            <circle cx="68" cy="21" r="3.6" />
            <circle cx="50" cy="32" r="3" />
            <circle cx="50" cy="53" r="3" />
          </g>
          <g fill="var(--teal)" stroke="white">
            <circle cx="68" cy="6" r="5.5" />
            <circle cx="68" cy="63" r="5.5" />
          </g>
        </svg>
        <strong>100</strong>
        <span>{id ? 'Senyawa' : 'Compounds'}</span>
      </div>
      <div>
        <img src={import.meta.env.BASE_URL + 'figures/thumbs/5ccv.webp'} alt="" loading="lazy" />
        <strong>6</strong>
        <span>{id ? 'Target protein' : 'Protein targets'}</span>
      </div>
      <div>
        <svg viewBox="0 0 90 74" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M5 13v45h80V13zM5 21h80M5 50h80" strokeLinejoin="round" />
          {Array.from({ length: 24 }, (_, i) => (
            <circle
              key={i}
              r="3.1"
              cx={12.5 + (i % 8) * 9.3}
              cy={26.5 + Math.floor(i / 8) * 9}
              strokeWidth="1"
              fill={[2, 7, 9, 12, 14, 17, 21].includes(i) ? '#178a97' : '#daebf8'}
              stroke={i % 2 ? '#4e82b3' : '#1b6396'}
            />
          ))}
          <path d="M15 58v6h60v-6M10 17h9" />
        </svg>
        <strong>594</strong>
        <span>{id ? 'Simulasi docking' : 'Docking runs'}</span>
      </div>
      <div>
        <svg viewBox="0 0 90 74" fill="none" stroke="currentColor" aria-hidden>
          <path d="M9 7v55h77" strokeWidth="1.75" />
          <path d="M10 45h76M10 27h76M10 10h76" stroke="var(--line)" strokeWidth="1" />
          <polyline
            points={trace.map(([x, y]) => (11 + x * 1.5).toFixed(2) + ',' + (60 - y * 1.22).toFixed(2)).join(' ')}
            stroke="var(--teal)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <strong>50 ns</strong>
        <span>{id ? 'Per simulasi MD' : 'Per MD run'}</span>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Masthead, JournalFooter, Icon } from '../components/Journal'
import { Film } from '../components/Film'
import { StudyDiagram } from '../components/StudyDiagram'
import { MultiLineChart } from '../components/MultiLineChart'
import { useT } from '../i18n'
import md from '../../public/data/md.json'
import result from '../../public/data/ns5_enrichment_current.json'

const sections = [
  ['hero', 'Film'],
  ['problem', 'Study'],
  ['how', 'Methods'],
  ['results', 'Results'],
  ['rigor', 'Validation'],
  ['about', 'About'],
]
const route = '/app/binding?target=DENV_NS3&drug=celecoxib'
const title = 'Repurposing existing drugs for neglected tropical diseases'
const series = [
  { label: 'Celecoxib', color: '#1859ad', pts: md.series.celecoxib.mindist as [number, number][] },
  { label: 'Methotrexate', color: '#00867f', pts: md.series.methotrexate.mindist as [number, number][] },
  { label: 'Dasabuvir', color: '#c75925', pts: md.series.dasabuvir.mindist as [number, number][] },
]
function ProteinFigure() {
  const { loc, t } = useT()
  const dialog = useRef<HTMLDialogElement>(null)
  const id = loc === 'id'
  const image = (fullSize = false) => (
    <div className="protein-graphic">
      <img
        alt={
          id
            ? 'Pita struktur NS3 dengan prediksi posisi celecoxib berwarna jingga.'
            : 'NS3 ribbon structure with a predicted celecoxib pose in orange.'
        }
        src={import.meta.env.BASE_URL + (fullSize ? 'figures/ns3-complex.webp' : 'figures/ns3-inline.webp')}
        fetchPriority={fullSize ? 'auto' : 'low'}
        loading="lazy"
        width="1972"
        height="1547"
      />
      <svg viewBox="0 0 580 455" aria-hidden="true">
        <g className="leaders" fill="none">
          <path d="M13 146H95L168 238" />
          <path d="M561 19H407L365 108" />
          <path d="M562 423H445L329 256" />
        </g>
        <g stroke="white" strokeWidth="1.6">
          <circle cx="168" cy="238" r="4" fill="#046566" />
          <circle cx="365" cy="108" r="4" fill="#113d75" />
          <circle cx="329" cy="256" r="4" fill="#ac4d13" />
        </g>
        <text x="13" y="136">
          {id ? 'Domain protease' : 'Protease domain'}
        </text>
        <text x="561" y="11" textAnchor="end">
          {id ? 'Domain helikase' : 'Helicase domain'}
        </text>
        <text x="562" y="413" textAnchor="end">
          Celecoxib
        </text>
      </svg>
    </div>
  )
  const caption = (
    <span>
      <span className="fignum">{id ? 'Gbr.' : 'Fig.'} 1</span>
      {id ? 'NS3 dengue dengan pose prediksi celecoxib' : 'Dengue NS3 with a predicted celecoxib pose'}
    </span>
  )
  return (
    <figure className="cover-plate">
      <button
        className="zoom-plate"
        onClick={() => dialog.current?.showModal()}
        aria-label={t('Enlarge figure')}
      >
        {image()}
      </button>
      <figcaption>
        {caption}
        <button
          title={t('Enlarge figure')}
          aria-label={t('Enlarge figure')}
          onClick={() => dialog.current?.showModal()}
        >
          <Icon name="expand" size={18} />
        </button>
      </figcaption>
      <dialog
        className="plate-modal"
        ref={dialog}
        aria-label={t('Figure 1')}
        onClick={(e) => {
          if (e.currentTarget === e.target) dialog.current?.close()
        }}
      >
        <button className="close-plate" aria-label={t('Close')} onClick={() => dialog.current?.close()}>
          <Icon name="close" size={22} />
        </button>
        {image(true)}
        <div>{caption}</div>
        <p>
          {id ? 'Struktur protein' : 'Protein structure'} ·{' '}
          <a href="https://www.rcsb.org/structure/2VBC">PDB 2VBC</a>,{' '}
          {id
            ? 'rantai A. Posisi ligan diprediksi oleh docking.'
            : 'chain A. Docking predicts the position of the ligand.'}
        </p>
        <a className="text-link" href={route}>
          <Icon name="model" />
          {t('View in 3D')}
          <Icon name="next" />
        </a>
      </dialog>
    </figure>
  )
}

export default function Study() {
  const { t, loc } = useT()
  const l = (en: string, id: string) => (loc === 'id' ? id : en)
  const [active, setActive] = useState('hero')
  const requested = useRef('')
  const [scrolled, setScrolled] = useState(false)
  const heading = l(title, 'Alih fungsi obat untuk penyakit tropis terabaikan')
  useEffect(() => {
    document.title = 'GeneTropica | ' + (loc === 'id' ? 'Lima Puluh Nanodetik' : 'Fifty Nanoseconds')
  }, [loc])
  useEffect(() => {
    function sync() {
      setScrolled(window.scrollY > 24)
      const current = sections.filter(
        ([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 165,
      )
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3
      // On tall screens the last two anchors may share a scroll position.
      const top = requested.current
        ? document.getElementById(requested.current)?.getBoundingClientRect().top
        : undefined
      setActive(
        bottom
          ? top !== undefined && top >= 60
            ? requested.current
            : 'about'
          : (current.at(-1)?.[0] ?? 'hero'),
      )
    }
    function readHash() {
      const hash = window.location.hash.slice(1)
      requested.current = sections.some(([id]) => id === hash) ? hash : ''
      sync()
    }
    readHash()
    const hash = window.location.hash.slice(1)
    if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: 'instant' })
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('hashchange', readHash)
    return () => {
      window.removeEventListener('scroll', sync)
      window.removeEventListener('hashchange', readHash)
    }
  }, [])
  return (
    <>
      <Masthead study scrolled={scrolled}>
        <nav className="journal-links" id="main-nav" aria-label={t('Study')}>
          {sections.map(([id, key]) => (
            <a
              key={id}
              href={'#' + id}
              onClick={() => {
                requested.current = id
                setActive(id)
              }}
              aria-current={active === id ? 'location' : undefined}
            >
              {t(key)}
            </a>
          ))}
        </nav>
      </Masthead>
      <main id="content">
        <Film />
        <article className="wrap manuscript">
          <section className="study-intro" id="problem">
            <div className="section-index">
              {t('Computational study')}
              <span>2026</span>
            </div>
            <h2>{heading}</h2>
            <div className="byline">
              <a href="https://www.russellyoung.id" target="_blank" rel="noopener">
                Russell Young <Icon name="out" size={14} />
              </a>
              <span>British School Jakarta, Indonesia</span>
            </div>
            <div className="spread abstract">
              <div>
                <h3>{l('Abstract', 'Abstrak')}</h3>
                <p>
                  {l(
                    'GeneTropica asks whether existing medicines could help fight dengue, chikungunya and leptospirosis, three diseases that affect people in Indonesia.',
                    'GeneTropica mengkaji potensi obat yang sudah ada untuk melawan tiga penyakit di Indonesia, yaitu dengue, chikungunya, dan leptospirosis.',
                  )}
                </p>
                <p>
                  {l(
                    'The study compared 100 compounds across six protein structures. The rankings changed when the analysis accounted for molecular size. A separate test on one dengue protein found that docking scores performed close to chance.',
                    'Studi ini membandingkan 100 senyawa terhadap enam struktur protein. Peringkat berubah ketika ukuran molekul diperhitungkan. Dalam pengujian terpisah pada satu protein dengue, skor docking mendekati hasil tebakan acak.',
                  )}
                </p>
                <p>
                  {l(
                    'Three simulations then tracked how individual molecules moved in water. The findings raise questions for laboratory testing. They cannot establish whether a medicine works in people.',
                    'Tiga simulasi kemudian melacak pergerakan tiap molekul di dalam air. Temuan ini memunculkan pertanyaan untuk diuji di laboratorium dan belum membuktikan khasiat obat pada manusia.',
                  )}
                </p>
                <a href={route} className="text-link">
                  <Icon name="model" size={20} />
                  {l('Explore the 3D model', 'Jelajahi model 3D')} <Icon name="next" />
                </a>
              </div>
              <ProteinFigure />
            </div>
          </section>
          <figure className="process-plate">
            <div>
              <h3>{l('Study design', 'Desain studi')}</h3>
              <p>
                {l(
                  'Of the 100 compounds, 99 produced scores against all six protein structures. Three drugs were studied in separate simulations.',
                  'Dari 100 senyawa, 99 menghasilkan skor terhadap keenam struktur protein. Tiga obat dipelajari dalam simulasi terpisah.',
                )}
              </p>
              <a className="text-link" href="/app/diseases">
                {l('Diseases and protein targets', 'Penyakit dan target protein')} <Icon name="next" />
              </a>
            </div>
            <StudyDiagram trace={md.series.dasabuvir.mindist} />
            <figcaption>
              <span className="fignum">{l('Fig.', 'Gbr.')} 2</span>
              {l(
                'From the compound library to molecular dynamics.',
                'Dari pustaka senyawa ke dinamika molekuler.',
              )}
            </figcaption>
          </figure>
          <section className="paper-section" id="how">
            <span className="section-index">{l('How the study works', 'Proses penelitian')}</span>
            <h2>{t('Methods')}</h2>
            <div className="method-grid" id="idea">
              <div>
                <h3>{l('Compound library', 'Pustaka senyawa')}</h3>
                <p>
                  {l(
                    'The library included both approved medicines and investigational drugs. One compound, auranofin, contains gold and could not be scored by the docking software.',
                    'Pustaka ini mencakup obat yang telah mendapat izin edar dan obat eksperimental. Satu senyawa, auranofin, mengandung emas sehingga perangkat lunak docking tidak dapat memberikan skor.',
                  )}
                </p>
              </div>
              <div>
                <h3>{l('Comparing scores', 'Perbandingan skor')}</h3>
                <p>
                  {l(
                    'Each compound was assessed by its docking score and ligand efficiency, which normalises the score by the number of heavy atoms. A machine-learning model provided a separate score for each compound.',
                    'Setiap senyawa dinilai berdasarkan skor docking dan efisiensi ligan, yang menormalkan skor dengan jumlah atom berat. Model pembelajaran mesin memberi skor terpisah untuk setiap senyawa.',
                  )}
                </p>
              </div>
              <div>
                <h3>{t('Molecular dynamics')}</h3>
                <p>
                  {l(
                    'Three 50 ns simulations tracked the distance between each drug and dengue NS5. Each simulation started with the drug in the surrounding solvent. A single run cannot establish binding strength.',
                    'Tiga simulasi 50 ns melacak jarak antara tiap obat dan NS5 dengue. Pada awal simulasi, obat berada dalam pelarut di sekitar protein. Satu simulasi tidak dapat memastikan kekuatan ikatan.',
                  )}
                </p>
              </div>
            </div>
            <a className="text-link" href="/app/methods">
              {l('Full methods and data sources', 'Metode lengkap dan sumber data')}
              <Icon name="next" />
            </a>
          </section>
          <section className="spread paper-section results" id="results">
            <div>
              <span className="section-index">{t('Molecular dynamics')}</span>
              <h2>{t('Results')}</h2>
              <p>
                {l(
                  'The two scoring methods favoured different compound classes. Hepatitis C antivirals often had the strongest raw docking scores, while nucleoside analogues tended to rank higher by ligand efficiency.',
                  'Kedua metode penilaian mengunggulkan kelompok senyawa yang berbeda. Antivirus hepatitis C sering memiliki skor docking mentah terbaik, sedangkan analog nukleosida cenderung lebih tinggi menurut efisiensi ligan.',
                )}
              </p>
              <p>
                {l(
                  'The simulations also showed different patterns. Celecoxib approached NS5 at about 3 ns and methotrexate at about 14 ns. Dasabuvir did not settle into a stable pose during the 50 ns observation.',
                  'Simulasi juga menunjukkan pola yang berbeda. Celecoxib mendekati NS5 sekitar 3 ns dan methotrexate sekitar 14 ns. Dasabuvir tidak mencapai pose stabil selama pengamatan 50 ns.',
                )}
              </p>
              <a className="text-link" href="/app/explore">
                {l('Compare candidates', 'Bandingkan kandidat')}
                <Icon name="next" />
              </a>
            </div>
            <figure>
              <MultiLineChart
                xLabel={l('Time (ns)', 'Waktu (ns)')}
                yLabel={l('Minimum distance (Å)', 'Jarak minimum (Å)')}
                lines={series}
                yMin={0}
              />
              <figcaption>
                <span className="fignum">{l('Fig.', 'Gbr.')} 3</span>
                {l(
                  'Closest distance between each drug and the NS5 protein over 50 ns. Each line represents one simulation.',
                  'Jarak terdekat antara tiap obat dan protein NS5 selama 50 ns. Setiap garis mewakili satu simulasi.',
                )}{' '}
                <a href="/app/md">{l('Replay trajectories', 'Putar lintasan')}</a>
              </figcaption>
            </figure>
          </section>
          <section className="spread paper-section validation" id="rigor">
            <div>
              <span className="section-index">{l('Testing the predictions', 'Menguji prediksi')}</span>
              <h2>{l('Validation and limitations', 'Validasi dan keterbatasan')}</h2>
              <p>
                {l(
                  'In the corrected NS5 benchmark, the docking scores could not distinguish eight known inhibitors from 80 matched comparison compounds. The area under the ROC curve was 0.49 (95% confidence interval 0.31–0.68). A value of 0.50 represents chance.',
                  'Dalam evaluasi NS5 yang dikoreksi, skor docking tidak dapat membedakan delapan inhibitor dari 80 senyawa pembanding yang dipadankan. Luas di bawah kurva ROC adalah 0,49 (interval kepercayaan 95% 0,31–0,68). Nilai 0,50 menunjukkan peluang acak.',
                )}
              </p>
              <p>
                {l(
                  'Only NS5 underwent this evaluation. The original NS5 scores have been superseded. The dashboard preserves the earlier results and documents their limitations.',
                  'Hanya NS5 yang menjalani evaluasi ini. Skor awal NS5 sudah digantikan. Dasbor menyimpan hasil awal dan menjelaskan keterbatasannya.',
                )}
              </p>
              <p>
                {l(
                  'One structure label also needs review. The dataset lists LipL32, but ',
                  'Satu label struktur juga perlu diverifikasi. Data studi mencantumkan LipL32, tetapi ',
                )}
                <a href="https://www.rcsb.org/structure/3FRH">PDB 3FRH</a>{' '}
                {l('identifies the protein as RmtB.', 'mengidentifikasi protein ini sebagai RmtB.')}
              </p>
              <a className="text-link" href="/app/validation">
                {l('Read the validation record', 'Baca catatan validasi')}
                <Icon name="next" />
              </a>
            </div>
            <figure>
              <MultiLineChart
                lines={[
                  {
                    label: 'NS5 · AUC ' + result.auc.toFixed(2),
                    color: '#1859ad',
                    pts: result.roc as [number, number][],
                  },
                  {
                    label: t('Random'),
                    color: '#6c7784',
                    reference: true,
                    pts: [
                      [0, 0],
                      [1, 1],
                    ],
                  },
                ]}
                xLabel={t('false positive rate')}
                yLabel={t('true positive rate')}
                yMin={0}
              />
              <figcaption>
                <span className="fignum">{l('Fig.', 'Gbr.')} 4</span>
                {l(
                  'Receiver operating characteristic (ROC) curve for the corrected NS5 benchmark. The dashed diagonal shows chance performance.',
                  'Kurva karakteristik operasi penerima (ROC) untuk evaluasi NS5 yang dikoreksi. Garis putus-putus menunjukkan peluang acak.',
                )}
              </figcaption>
            </figure>
          </section>
          <section className="paper-section about" id="about">
            <span className="section-index">GeneTropica</span>
            <h2>{l('About this study', 'Tentang studi ini')}</h2>
            <div className="spread">
              <div>
                <p>
                  {loc === 'id' ? (
                    <>
                      Saya membuat GeneTropica.com untuk menapis <strong>pustaka berisi 100 senyawa</strong> terhadap{' '}
                      <strong>tiga protein virus dengue</strong> menggunakan <strong>docking molekuler</strong> dan
                      pembelajaran mesin.
                    </>
                  ) : (
                    <>
                      I built GeneTropica.com to screen <strong>a library of 100 compounds</strong> against{' '}
                      <strong>three dengue virus proteins</strong> using <strong>molecular docking</strong> and machine
                      learning.
                    </>
                  )}
                </p>
                <p>
                  {l(
                    'Through this project, I explored how computational models can help identify promising research directions, and how easily their predictions can be misleading without proper validation.',
                    'Melalui proyek ini, saya mempelajari bagaimana model komputasi dapat membantu menemukan arah penelitian yang menjanjikan, serta betapa mudahnya prediksi model tersebut menyesatkan kita tanpa validasi yang memadai.',
                  )}
                </p>
                <p>
                  {l(
                    'I’ve made my data, simulations and findings available so you can explore the evidence yourself, understand the limitations and discover what questions remain unanswered.',
                    'Saya membagikan data, simulasi, dan temuan saya agar Anda dapat menelaah sendiri bukti yang ada, memahami keterbatasannya, dan menemukan pertanyaan yang masih belum terjawab.',
                  )}
                </p>
                <p className="study-signature">
                  <a href="https://www.russellyoung.id">Russell Young</a>
                  <span>British School Jakarta, Indonesia</span>
                </p>
                <a className="text-link" href="/app/">
                  {l('Open the research dashboard', 'Buka dasbor riset')}
                  <Icon name="next" />
                </a>
              </div>
              <div>
                <h3>{l('Figure sources', 'Sumber gambar')}</h3>
                <p>
                  {l(
                    'The protein ribbons in Figures 1 and 2 use chain A of ',
                    'Pita protein pada Gambar 1 dan 2 menggunakan rantai A dari ',
                  )}
                  <a href="https://www.rcsb.org/structure/2VBC">PDB 2VBC</a> {l('and', 'dan')}{' '}
                  <a href="https://www.rcsb.org/structure/5CCV">PDB 5CCV</a>.{' '}
                  {l(
                    'The orange ligand in Figure 1 shows a docking prediction. Figures 3 and 4 use the GeneTropica results.',
                    'Ligan jingga pada Gambar 1 adalah prediksi docking. Gambar 3 dan 4 menggunakan hasil GeneTropica.',
                  )}
                </p>
                <button className="text-link" onClick={() => window.print()}>
                  <Icon name="print" />
                  {l('Print or save as PDF', 'Cetak atau simpan sebagai PDF')}
                </button>
              </div>
            </div>
          </section>
        </article>
      </main>
      <JournalFooter />
    </>
  )
}

import { TargetCards } from '../components/TargetCards'
import { useT } from '../i18n'

export default function Diseases() {
  const { t, loc } = useT()
  return (
    <div className="wrap">
      <h1>{t('Disease Overview')}</h1>
      <p className="lede">
        {loc === 'id'
          ? 'Studi ini mencakup dua penyakit virus dan satu penyakit bakteri di Indonesia. Pilih protein untuk meninjau hasil penapisan.'
          : 'The study covers two viral diseases and one bacterial disease in Indonesia. Select a protein to review its screening results.'}
      </p>
      <TargetCards />
    </div>
  )
}

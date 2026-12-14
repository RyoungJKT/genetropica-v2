import { useT } from '../../i18n'

export function LoadingDynamics() {
  const { t } = useT()
  return (
    <div className="wrap md-page">
      <h1>{t('Molecular Dynamics')}</h1>
      <p role="status">{t('Loading simulation...')}</p>
    </div>
  )
}

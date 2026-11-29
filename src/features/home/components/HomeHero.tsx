import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BUSINESS } from '../../../lib/config';
import { DEMO_ENTRY } from '../../../lib/routes';
import { clockLabel, durationLabel, heroRecord } from '../model';
import './home.css';

/**
 * Primeira tela da home: diz o que a RODAR faz, mostra o resultado (o registro de uma viagem de exemplo,
 * com dados fictícios) e leva à demo. A história 3D vem logo abaixo.
 */
export function HomeHero({ ready }: { ready: boolean }) {
  const { t, i18n } = useTranslation();
  const record = heroRecord();
  const money = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'currency', currency: 'BRL' });
  const wait = durationLabel(record.waitedMin);
  const rows = [
    { key: 'notice', value: t('home.hero.record.values.notice', { time: clockLabel(record.noticeAtMin) }) },
    { key: 'window', value: t('home.hero.record.values.window', { start: clockLabel(record.windowStartMin), end: clockLabel(record.windowEndMin) }) },
    { key: 'arrival', value: t(record.insideWindow ? 'home.hero.record.values.arrivalInside' : 'home.hero.record.values.arrivalOutside', { time: clockLabel(record.arrivedAtMin) }) },
    { key: 'unload', value: t(record.unloadedNextDay ? 'home.hero.record.values.unloadNextDay' : 'home.hero.record.values.unload', { time: clockLabel(record.unloadedAtMin) }) },
    { key: 'wait', value: t('home.hero.record.values.wait', { wait, excess: durationLabel(record.excessMin) }) },
    { key: 'reason', value: t('home.hero.record.values.reason') },
  ] as const;

  return (
    <header className="home-hero" data-ready={ready}>
      <div className="home-hero-grid" aria-hidden="true" />
      <div className="home-hero-layout">
        <div className="home-hero-copy">
          <p className="home-eyebrow">{t('home.hero.eyebrow')}</p>
          <h1 className="home-hero-title">{t('home.hero.title', { wait })}</h1>
          <p className="home-hero-subtitle">{t('home.hero.subtitle')}</p>
          <div className="home-hero-actions">
            <Link to={DEMO_ENTRY} className="home-button home-button-primary">{t('home.hero.primary')}</Link>
            <a href="#como-funciona" className="home-button home-button-secondary">{t('home.hero.secondary')}</a>
          </div>
          <p className="home-hero-note">{t('home.hero.note')}</p>
          <p className="home-hero-source">
            {t('home.hero.source', { wait })} <a href="#fontes">{t('home.hero.sourceLink')}</a>
          </p>
        </div>

        <section className="home-hero-record" aria-labelledby="home-hero-record-title">
          <div className="home-hero-record-heading">
            <h2 id="home-hero-record-title">{t('home.hero.record.title')}</h2>
            <span className="home-hero-record-badge">{t('home.hero.record.badge')}</span>
          </div>
          <dl>
            {rows.map((row) => (
              <div key={row.key}>
                <dt>{t(`home.hero.record.labels.${row.key}`)}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="home-hero-record-total">
            <span>{t('home.hero.record.total')}</span>
            <strong>{money.format(record.stay)}</strong>
          </p>
          <p className="home-hero-record-rule">
            {t('home.hero.record.rule', { tons: record.capacityTons, rate: money.format(BUSINESS.stayRatePerTonHour), hours: BUSINESS.franchiseHours })}
          </p>
        </section>
      </div>
      <a href="#experiencia" className="home-scroll-hint">{t('home.hero.scroll')}</a>
    </header>
  );
}

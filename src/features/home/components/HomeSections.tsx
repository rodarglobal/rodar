import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LANDING_EXAMPLE } from '../../../lib/config';
import { APP_ROUTES, DEMO_ENTRY } from '../../../lib/routes';
import { HOME_FIELD_EVIDENCE_URL, HOME_FIELD_REPORTS, HOME_FIELD_VOICES, HOME_SOURCES, HOME_SOURCE_GROUPS, fieldReportStay } from '../model';

/** Citação do princípio de produto, em faixa escura com recortes. */
export function HomeVoice() {
  const { t } = useTranslation();
  return (
    <section className="home-voice" aria-labelledby="home-voice-eyebrow">
      <p id="home-voice-eyebrow" className="home-voice-eyebrow">{t('home.voice.eyebrow')}</p>
      <blockquote>
        <p>{t('home.voice.quote')}</p>
        <footer>{t('home.voice.caption')}</footer>
      </blockquote>
    </section>
  );
}

const AUDIENCE = ['carriers', 'drivers', 'receivers', 'cco', 'shippers', 'risk'] as const;

/** Para quem é a RODAR. */
export function HomeAudience() {
  const { t } = useTranslation();
  return (
    <section className="home-light home-audience" aria-labelledby="home-audience-title">
      <h2 id="home-audience-title" className="home-light-title">{t('home.audience.title')}</h2>
      <ul className="home-audience-grid">
        {AUDIENCE.map((key) => (
          <li key={key}>
            <h3>{t(`home.audience.items.${key}.title`)}</h3>
            <p>{t(`home.audience.items.${key}.body`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PLANS = ['quick', 'growing', 'network'] as const;

/** Cada cartão abre a parte da Demo que ele descreve: o app do motorista, a fila de alertas e as análises. */
const PLAN_DEMO: Record<(typeof PLANS)[number], string> = {
  quick: DEMO_ENTRY,
  growing: APP_ROUTES.dashboard,
  network: APP_ROUTES.metrics,
};

/** Por onde começar: três tamanhos de operação. */
export function HomeStart() {
  const { t } = useTranslation();
  return (
    <section className="home-light home-start" aria-labelledby="home-start-title">
      <h2 id="home-start-title" className="home-light-title">
        {t('home.start.titleA')}
        <br />
        {t('home.start.titleB')}
      </h2>
      <ol className="home-start-grid">
        {PLANS.map((plan) => (
          <li key={plan} className="home-start-card" data-plan={plan}>
            <p className="home-card-tag">{t(`home.start.plans.${plan}.tag`)}</p>
            <h3>{t(`home.start.plans.${plan}.title`)}</h3>
            <p>{t(`home.start.plans.${plan}.body`)}</p>
            <ul className="home-start-includes">
              {(t(`home.start.plans.${plan}.includes`, { returnObjects: true }) as string[]).map((item) => <li key={item}>{item}</li>)}
            </ul>
            <Link className="home-start-cta" to={PLAN_DEMO[plan]}>{t(`home.start.plans.${plan}.cta`)}</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** De onde vêm os números: fontes públicas com link para o documento original, em dois grupos. */
export function HomeSources() {
  const { t } = useTranslation();
  return (
    <section id="fontes" className="home-light home-sources" aria-labelledby="home-sources-title">
      <div>
        <p className="home-light-eyebrow home-align-left">{t('home.sources.eyebrow')}</p>
        <h2 id="home-sources-title">{t('home.sources.title')}</h2>
        <p>{t('home.sources.subtitle')}</p>
        <p className="home-sources-note">{t('home.sources.note')}</p>
      </div>
      <div>
        {HOME_SOURCE_GROUPS.map((group) => (
          <div key={group} className="home-sources-group">
            <h3>{t(`home.sources.groups.${group}`)}</h3>
            <ul>
              {HOME_SOURCES.filter((source) => source.group === group).map((source) => (
                <li key={source.key}>
                  <strong>{t(`home.sources.items.${source.key}.fact`)}</strong>
                  <p>{t(`home.sources.items.${source.key}.detail`)}</p>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {t(`home.sources.items.${source.key}.name`)}
                    <span className="home-sr-only"> ({t('home.sources.openLabel')})</span>
                    <span aria-hidden="true"> ↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** O que ouvimos em campo: relatos de quem recebe carga, com os limites ditos na própria seção. */
export function HomeField() {
  const { t, i18n } = useTranslation();
  const money = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  return (
    <section id="campo" className="home-light home-sources home-field" aria-labelledby="home-field-title">
      <div>
        <p className="home-light-eyebrow home-align-left">{t('home.field.eyebrow')}</p>
        <h2 id="home-field-title">{t('home.field.title')}</h2>
        <p>{t('home.field.subtitle')}</p>
        <p className="home-sources-note">{t('home.field.note')}</p>
      </div>
      <div className="home-sources-group">
        <ul>
          {HOME_FIELD_REPORTS.map((report) => (
            <li key={report.key}>
              <strong>{t(`home.field.items.${report.key}.fact`)}</strong>
              <p>{t(`home.field.items.${report.key}.detail`)}</p>
              <p>{t('home.field.stay', { tons: LANDING_EXAMPLE.capacityTons, value: money.format(fieldReportStay(report.waitHours)) })}</p>
              <span className="home-field-place">{t(`home.field.items.${report.key}.place`)}</span>
            </li>
          ))}
          <li>
            <strong>{t('home.field.verdict.fact')}</strong>
            <p>{t('home.field.verdict.detail')}</p>
          </li>
          {HOME_FIELD_VOICES.map((voice) => (
            <li key={voice}>
              <strong>{t(`home.field.voices.${voice}.fact`)}</strong>
              <p>{t(`home.field.voices.${voice}.detail`)}</p>
              <span className="home-field-place">{t(`home.field.voices.${voice}.place`)}</span>
            </li>
          ))}
        </ul>
        <a href={HOME_FIELD_EVIDENCE_URL} target="_blank" rel="noopener noreferrer">
          {t('home.field.link')}
          <span className="home-sr-only"> ({t('home.sources.openLabel')})</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      </div>
    </section>
  );
}

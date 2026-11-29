import { useTranslation } from 'react-i18next';
import { HOME_SOURCES, HOME_SOURCE_GROUPS } from '../model';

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
            <a className="home-start-cta" href="#contato">{t(`home.start.plans.${plan}.cta`)}</a>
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

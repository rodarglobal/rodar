import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

const REASONS = ['demo', 'pilot', 'partnership', 'other'] as const;

/** Contato comercial do time. */
export const TEAM_CONTACT_EMAIL = 'contatorodar.global@rodar.com';

/** Contato: valida no navegador e abre o e-mail do visitante com a mensagem pronta (mailto); o site não guarda nada. */
export function HomeContact() {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const bullets = t('home.contact.bullets', { returnObjects: true }) as string[];

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? '').trim() || '-';
    const values = {
      name: value('name'), role: value('role'), company: value('company'), phone: value('phone'), email: value('email'),
      reason: t(`home.contact.reasons.${value('reason')}`),
    };
    const subject = t('home.contact.mailSubject', { ...values, interpolation: { escapeValue: false } });
    const body = t('home.contact.mailBody', { ...values, interpolation: { escapeValue: false } });
    window.location.href = `mailto:${TEAM_CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  const field = (
    name: 'name' | 'role' | 'phone' | 'email' | 'company',
    { required = true, type = 'text', autoComplete }: { required?: boolean; type?: string; autoComplete?: string } = {},
  ) => (
    <label className={`home-field home-field-${name}`}>
      <span>
        {t(`home.contact.fields.${name}`)}
        {required ? <abbr title={t('home.contact.required')}> *</abbr> : null}
      </span>
      <input
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        placeholder={t(`home.contact.fields.${name}Placeholder`)}
        onChange={() => setSent(false)}
      />
    </label>
  );

  return (
    <section id="contato" className="home-contact" aria-labelledby="home-contact-title">
      <h2 id="home-contact-title">
        {t('home.contact.titleA')}
        <span className="home-highlight">{t('home.contact.titleHighlight')}</span>{' '}
        <span className="home-contact-title-muted">{t('home.contact.titleB')}</span>
      </h2>
      <div className="home-contact-body">
        <div>
          <p>
            {t('home.contact.intro')}{' '}
            <a className="home-contact-link" href={`mailto:${TEAM_CONTACT_EMAIL}`}>{t('home.contact.teamLink')}</a>{' '}
            {t('home.contact.introAfter')}
          </p>
          <p>{t('home.contact.listLead')}</p>
          <ul>{bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
        </div>
        <form className="home-contact-form" onSubmit={submit}>
          {field('name', { autoComplete: 'name' })}
          {field('role', { autoComplete: 'organization-title' })}
          {field('phone', { required: false, type: 'tel', autoComplete: 'tel' })}
          {field('email', { type: 'email', autoComplete: 'email' })}
          {field('company', { autoComplete: 'organization' })}
          <label className="home-field home-field-reason">
            <span>{t('home.contact.fields.reason')}<abbr title={t('home.contact.required')}> *</abbr></span>
            <select name="reason" required defaultValue="demo" onChange={() => setSent(false)}>
              {REASONS.map((reason) => (
                <option key={reason} value={reason}>{t(`home.contact.reasons.${reason}`)}</option>
              ))}
            </select>
          </label>
          <button type="submit">{t('home.contact.submit')}</button>
          <p role="status" className="home-form-note">{t(sent ? 'home.contact.checked' : 'home.contact.sent')}</p>
        </form>
      </div>
    </section>
  );
}

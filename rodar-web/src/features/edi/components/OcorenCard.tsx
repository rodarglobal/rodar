import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../../services/api/client';
import type { BackendEdiPartner } from '../../../services/api/types';
import { buildTripDossier } from '../../../services/mock/dossier';
import { getApiClient, useOps } from '../../../services/operations';
import type { Trip } from '../../../types/ops';
import { buildDemoOcoren, KNOWN_OCOREN_CODES, OCOREN_31_SIZE, OCOREN_50_SIZE, parseOcoren, type OcorenFile, type OcorenMoment } from '../model';
import './edi.css';

const known: readonly string[] = KNOWN_OCOREN_CODES;

/** Salva o texto com um byte por caractere, como o backend grava (cp1252). */
function saveFile(file: OcorenFile) {
  const bytes = Uint8Array.from(file.text, (character) => character.charCodeAt(0) & 0xff);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = file.fileName; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const when = (moment: OcorenMoment | null) => moment ? `${moment.date} ${moment.time}`.trim() : '—';

/** OCOREN da viagem: prévia das ocorrências e download. Demo gera localmente; API pede ao backend. */
export function OcorenCard({ tripId }: { tripId: string }) {
  const trip = useOps((state) => state.trips.find((candidate) => candidate.id === tripId));
  if (!trip) return null;
  return trip.source === 'api' ? <ApiOcoren key={trip.id} trip={trip} /> : <DemoOcoren key={trip.id} trip={trip} />;
}

function DemoOcoren({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const events = useOps((state) => state.feed);
  // Só os eventos desta viagem mudam o arquivo; o relógio e os outros caminhões não.
  const ownEventIds = events.filter((event) => event.tripId === trip.id).map((event) => event.id).join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: ownEventIds resume `events` para esta viagem e evita refazer o arquivo a cada tick.
  const file = useMemo(() => {
    const invoice = buildTripDossier(trip).invoices[0];
    return buildDemoOcoren({ events, tripId: trip.id, invoice: { series: invoice.series, number: invoice.number } });
  }, [trip.id, trip.capacityTons, trip.receiverId, ownEventIds]);
  return (
    <OcorenView file={file} notice={t('edi.demoNotice')} emptyText={t('edi.empty')} hint={file && trip.phase !== 'unloaded' ? t('edi.pendingUnload') : null}
      action={file && <button type="button" className="trv-button" onClick={() => saveFile(file)}>{t('edi.download')}</button>} />
  );
}

function ApiOcoren({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const client = getApiClient();
  const [partners, setPartners] = useState<BackendEdiPartner[] | null>(null);
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [file, setFile] = useState<OcorenFile | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void client?.listEdiPartners(controller.signal).then((next) => {
      setPartners(next);
      setPartnerId((current) => current ?? next[0]?.id ?? null);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setPartners([]);
      setError(cause instanceof ApiError && [404, 405].includes(cause.status ?? 0) ? 'unsupported' : cause instanceof ApiError && [401, 403].includes(cause.status ?? 0) ? 'forbidden' : 'partners');
    });
    return () => controller.abort();
  }, [client]);

  // O backend avança a sequência a cada geração: só gera quando o operador pede.
  const generate = async () => {
    if (!client || !trip.backendId || partnerId === null || busy.current) return;
    busy.current = true; setPending(true); setError(null);
    try {
      const next = await client.downloadOcoren(trip.backendId, partnerId);
      const parsed = parseOcoren(next.text);
      const named = { fileName: next.fileName ?? parsed.suggestedName ?? `OCOREN_rota-${trip.backendId}.txt`, text: next.text };
      setFile(named);
      // Viagem sem ocorrência: o backend devolve só o cabeçalho. Não há o que mandar ao embarcador, então não baixa.
      if (parsed.rows.length > 0) saveFile(named);
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status ?? 0 : 0;
      setError(status === 409 ? 'notReady' : [401, 403].includes(status) ? 'forbidden' : [404, 405].includes(status) ? 'unsupported' : 'failed');
    } finally { busy.current = false; setPending(false); }
  };

  const action = partners === null ? <p role="status" className="edi-hint">{t('edi.loadingPartners')}</p>
    : partners.length === 0 ? (error ? null : <p className="edi-hint">{t('edi.noPartners')}</p>) : (
      <div className="edi-generate">
        <label>
          <span>{t('edi.partner')}</span>
          <select value={partnerId ?? ''} disabled={pending} onChange={(event) => { setPartnerId(Number(event.target.value)); setFile(null); }}>
            {partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.nome}</option>)}
          </select>
        </label>
        <button type="button" className="trv-button" data-variant="primary" disabled={pending || !trip.backendId || partnerId === null} aria-busy={pending} onClick={() => void generate()}>
          {t(pending ? 'edi.generating' : 'edi.generate')}
        </button>
      </div>
    );
  return <OcorenView file={file} notice={t('edi.apiNotice')} emptyText={t(file ? 'edi.generatedEmpty' : 'edi.emptyApi')} hint={null} action={action} error={error ? t(`edi.errors.${error}`) : null} />;
}

function OcorenView({ file, notice, emptyText, hint, action, error = null }: {
  file: OcorenFile | null; notice: string; emptyText: string; hint: string | null; action: ReactNode; error?: string | null;
}) {
  const { t } = useTranslation();
  const parsed = useMemo(() => file ? parseOcoren(file.text) : null, [file]);
  const size = parsed?.layout === '3.1' ? OCOREN_31_SIZE : OCOREN_50_SIZE;
  return (
    <section className="trv-card edi-card" aria-labelledby="edi-title">
      <header className="trv-card-heading">
        <h2 id="edi-title">{t('edi.title')}</h2>
        <span className="edi-badge">{t('edi.badge', { layout: parsed?.layout ?? '5.0' })}</span>
      </header>
      <p className="edi-notice">{notice}</p>
      {error && <p role="alert" className="trv-error">{error}</p>}
      {parsed && parsed.rows.length > 0 ? (
        <>
          <p className="edi-parties">{t('edi.parties', { sender: parsed.sender, recipient: parsed.recipient })} · <span className="edi-mono">{file?.fileName}</span></p>
          <div className="edi-table-wrap">
            <table className="edi-table">
              <thead>
                <tr>
                  <th scope="col">{t('edi.columns.code')}</th>
                  <th scope="col">{t('edi.columns.occurrence')}</th>
                  <th scope="col">{t('edi.columns.when')}</th>
                  <th scope="col">{t('edi.columns.arrival')}</th>
                  <th scope="col">{t('edi.columns.unloadEnd')}</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((row, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: as linhas do arquivo não têm identificador próprio e não mudam de ordem.
                  <tr key={index} data-proof={Boolean(row.arrival && row.unloadEnd)}>
                    <td className="edi-mono">{row.code}</td>
                    <td>
                      {known.includes(row.code) ? t(`edi.codes.${row.code}`) : t('edi.unknownCode', { code: row.code })}
                      {row.arrival && row.unloadEnd && <span className="edi-proof">{t('edi.proof')}</span>}
                      {row.freeText && <span className="edi-free">{row.freeText}</span>}
                    </td>
                    <td className="edi-mono">{when(row.occurredAt)}</td>
                    <td className="edi-mono">{when(row.arrival)}</td>
                    <td className="edi-mono">{when(row.unloadEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsed.wrongSizeLines > 0 && <p role="alert" className="trv-error">{t('edi.wrongSize', { count: parsed.wrongSizeLines })}</p>}
          <details className="edi-raw">
            <summary>{t('edi.raw', { count: parsed.lineCount, size })}</summary>
            {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a área rola nos dois eixos; sem foco, quem usa só teclado não alcança o fim das linhas de 250 posições. */}
            <pre tabIndex={0}>{file?.text}</pre>
          </details>
        </>
      ) : !error && <p role="status" className="trv-empty">{emptyText}</p>}
      {hint && <p className="edi-hint">{hint}</p>}
      {action && <div className="edi-actions">{action}</div>}
    </section>
  );
}

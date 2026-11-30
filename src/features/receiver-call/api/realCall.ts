import { API_BASE_URL } from '../../../lib/apiConfig';
import { ApiClient, ApiError } from '../../../services/api/client';
import { normalizeBrazilianMobile } from '../model';

/**
 * Demo pública: o visitante recebe no próprio celular a ligação do agente ao recebedor.
 * Ação explícita (número + aceite); um pedido por clique, sem repetição automática.
 * O backend valida de novo, limita por número, IP e dia, e devolve só o número mascarado.
 */
export type RealCallError = 'invalid_phone' | 'consent' | 'rate_limited' | 'unavailable' | 'failed';
/** `streamKey`: chave que libera, no stream da rota, o que foi dito ao telefone (só quem pediu a ligação a tem). */
export type RealCallResult = { ok: true; masked: string; routeId: number; streamKey: string | null } | { ok: false; error: RealCallError };

/**
 * O servidor sem ligação da demo (503: sem trunk SIP ou sem rota de demonstração) ou sem backend
 * configurado não oferece o cartão. A indisponibilidade vale para a sessão da página: o 503 é de
 * configuração do servidor, não um erro passageiro, e a próxima visita volta a perguntar.
 */
let serverUnavailable = false;
const listeners = new Set<() => void>();

export function realCallAvailable(): boolean {
  return Boolean(API_BASE_URL) && !serverUnavailable;
}

export function subscribeRealCallAvailability(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function markServerUnavailable() {
  if (serverUnavailable) return;
  serverUnavailable = true;
  for (const listener of listeners) listener();
}

export async function requestRealCall(phone: string, consent: boolean): Promise<RealCallResult> {
  if (!consent) return { ok: false, error: 'consent' };
  const normalized = normalizeBrazilianMobile(phone);
  if (!normalized) return { ok: false, error: 'invalid_phone' };
  if (!API_BASE_URL) return { ok: false, error: 'unavailable' };
  const client = new ApiClient(API_BASE_URL);
  try {
    const sso = await client.authSso();
    client.setAccessToken(sso.token);
    const call = await client.requestDemoCall(normalized, true);
    return { ok: true, masked: call.numero, routeId: call.rota_id, streamKey: call.chave ?? null };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) return { ok: false, error: 'rate_limited' };
    if (error instanceof ApiError && error.status === 503) {
      markServerUnavailable();
      return { ok: false, error: 'unavailable' };
    }
    if (error instanceof ApiError && error.status === 422) return { ok: false, error: 'invalid_phone' };
    return { ok: false, error: 'failed' };
  }
}

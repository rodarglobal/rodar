import { type DemoBridgeEffect, effectForClientAction, effectForEvent, effectForReceiverSpeech, effectForSpeech } from './demoBridge.js';

/**
 * URL do stream da rota. `VITE_API_BASE_URL` pode terminar em `/` (como na Vercel): sem tirar a barra,
 * o pedido sai como `//cco/stream`, o backend devolve 404 e o tour nunca sabe que a ligação acabou.
 */
export function demoStreamUrl(baseUrl: string, routeId: number, callKey?: string | null): string {
  const url = `${baseUrl.trim().replace(/\/+$/, '')}/cco/stream?rota_id=${encodeURIComponent(String(routeId))}`;
  // A chave da ligação real (POST /demo/ligar) libera o canal com o que foi dito ao telefone, só para quem pediu.
  return callKey ? `${url}&chave=${encodeURIComponent(callKey)}` : url;
}

/** Acompanha o `/cco/stream` da rota de demonstração enquanto a voz ao vivo ou a ligação real estão ativas. */
export function openDemoStream(baseUrl: string, routeId: number, onEffect: (effect: DemoBridgeEffect) => void, callKey?: string | null): () => void {
  const source = new EventSource(demoStreamUrl(baseUrl, routeId, callKey));
  const listen = (channel: string, read: (data: Record<string, unknown>) => DemoBridgeEffect | null) => {
    source.addEventListener(channel, (event) => {
      let data: unknown;
      try { data = JSON.parse((event as MessageEvent<string>).data); } catch { return; }
      if (!data || typeof data !== 'object') return;
      const record = data as Record<string, unknown>;
      if (record.rota_id !== undefined && record.rota_id !== routeId) return;
      const effect = read(record);
      if (effect) onEffect(effect);
    });
  };
  listen('acao_cliente', (data) => effectForClientAction(data.acao, data.tela));
  listen('evento', (data) => effectForEvent(data.tipo, data.mensagem, data.dados));
  listen('fala', (data) => effectForSpeech(data.papel, data.texto));
  listen('fala_demo', (data) => effectForReceiverSpeech(data.texto));
  return () => source.close();
}

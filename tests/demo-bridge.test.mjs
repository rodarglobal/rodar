import test from 'node:test';
import assert from 'node:assert/strict';
import { effectForClientAction, effectForEvent, effectForSpeech } from '../.cache/tests/services/livekit/demoBridge.js';

test('comandos do agente abrem as mesmas telas que no app', () => {
  assert.deepEqual(effectForClientAction('open_screen', 'mapa'), { kind: 'screen', screen: 'map' });
  assert.deepEqual(effectForClientAction('open_screen', 'documentos'), { kind: 'screen', screen: 'documents' });
  assert.deepEqual(effectForClientAction('open_screen', 'mensagens'), { kind: 'screen', screen: 'messages' });
  assert.deepEqual(effectForClientAction('open_screen', 'fila'), { kind: 'screen', screen: 'queue' });
  assert.deepEqual(effectForClientAction('open_document'), { kind: 'screen', screen: 'documents' });
  assert.deepEqual(effectForClientAction('open_navigation'), { kind: 'screen', screen: 'map' });
  assert.deepEqual(effectForClientAction('end_voice'), { kind: 'end_voice' });
  assert.equal(effectForClientAction('logout'), null);
  assert.equal(effectForClientAction('open_screen', 'desconhecida'), null);
});

test('marcos da viagem confirmados por voz avançam a viagem simulada', () => {
  assert.deepEqual(effectForEvent('retirada', '', {}), { kind: 'trip', command: 'start' });
  assert.deepEqual(effectForEvent('aproximacao', '', {}), { kind: 'trip', command: 'approach' });
  assert.deepEqual(effectForEvent('chegada_confirmada_voz', '', {}), { kind: 'trip', command: 'arrive' });
  assert.deepEqual(effectForEvent('descarga', '', {}), { kind: 'trip', command: 'unload' });
  assert.equal(effectForEvent('notificacao_cco', '', {}), null);
});

test('a ligação real ao recebedor aparece fala a fala e termina com a doca', () => {
  assert.deepEqual(effectForSpeech('recebedor', ' Olá, aqui é o AvisAI. '), { kind: 'receiver_line', who: 'agent', text: 'Olá, aqui é o AvisAI.' });
  assert.equal(effectForSpeech('motorista', 'Abrindo o mapa.'), null);
  assert.deepEqual(effectForEvent('fala_recebedor', 'Pode mandar para a doca 3', {}), { kind: 'receiver_line', who: 'receiver', text: 'Pode mandar para a doca 3' });
  assert.deepEqual(effectForEvent('resposta_recebedor', 'Recebedor respondeu', { doca: '3', previsao: '15:30' }), { kind: 'receiver_answer', dock: '3', time: '15:30' });
  assert.deepEqual(effectForEvent('ligacao_nao_atendida', '', {}), { kind: 'receiver_no_answer' });
});

test('stream da rota não ganha barra dupla quando a URL da API termina em /', async () => {
  const { demoStreamUrl } = await import('../.cache/tests/services/livekit/demoStream.js');
  assert.equal(demoStreamUrl('https://api.example.test/', 2), 'https://api.example.test/cco/stream?rota_id=2');
  assert.equal(demoStreamUrl('https://api.example.test//', 2), 'https://api.example.test/cco/stream?rota_id=2');
  assert.equal(demoStreamUrl(' http://127.0.0.1:8000 ', 7), 'http://127.0.0.1:8000/cco/stream?rota_id=7');
  assert.equal(demoStreamUrl('https://api.example.test/api/', 2), 'https://api.example.test/api/cco/stream?rota_id=2');
  // Com a chave da ligação real, o stream entrega também o que foi dito ao telefone.
  assert.equal(demoStreamUrl('https://api.example.test/', 2, 'a b/c'), 'https://api.example.test/cco/stream?rota_id=2&chave=a%20b%2Fc');
  assert.equal(demoStreamUrl('https://api.example.test/', 2, null), 'https://api.example.test/cco/stream?rota_id=2');
});

test('na ligação da Demo pública a fala de quem atende vem pelo canal com chave, não pelo evento gravado', async () => {
  const { effectForEvent, effectForReceiverSpeech } = await import('../.cache/tests/services/livekit/demoBridge.js');
  // O evento gravado é só a marca de que alguém respondeu: não vira linha no celular nem fala do tour.
  assert.equal(effectForEvent('fala_recebedor', '(fala de quem atende não é gravada na demo pública)', { omitida: true }), null);
  assert.deepEqual(effectForReceiverSpeech(' Doca 1 daqui 20 minutos '), { kind: 'receiver_line', who: 'receiver', text: 'Doca 1 daqui 20 minutos' });
  assert.equal(effectForReceiverSpeech('   '), null);
  assert.equal(effectForReceiverSpeech(undefined), null);
});

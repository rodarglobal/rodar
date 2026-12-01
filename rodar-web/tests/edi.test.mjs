import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpsStore } from '../.cache/tests/services/mock/engine.js';
import { buildTripDossier } from '../.cache/tests/services/mock/dossier.js';
import { OPENING_SCENE } from '../.cache/tests/lib/config.js';
import {
  buildDemoOcoren, DEMO_EDI, demoOccurrences, EdiFormatError, formatRecord, KNOWN_OCOREN_CODES,
  OCOREN_31_SIZE, OCOREN_50, OCOREN_50_CODES, OCOREN_50_SIZE, parseOcoren,
} from '../.cache/tests/features/edi/model.js';
import { ApiClient, ApiError } from '../.cache/tests/services/api/client.js';
import { ediEn, ediPt } from '../.cache/tests/assets/locales/edi.js';

const startDate = new Date(2026, 10, 22, 21, 45);
const cut = (line, pos, size) => line.slice(pos - 1, pos - 1 + size);
const isApiError = (code, status) => (error) => error instanceof ApiError && error.code === code && error.status === status;

/** Viagem da cena de abertura; `unloaded` avança até a descarga. */
function openingFile({ unloaded }) {
  const store = createOpsStore({ startDate, openingScene: true });
  if (unloaded) store.getState().tick(OPENING_SCENE.unloadInMin);
  const trip = store.getState().trips[OPENING_SCENE.tripIndex];
  const invoice = buildTripDossier(trip).invoices[0];
  const events = store.getState().feed;
  return { trip, events, invoice, file: buildDemoOcoren({ events, tripId: trip.id, invoice }) };
}

test('layout 5.0: campos contíguos fecham os 250 do registro, como no backend', () => {
  for (const record of Object.values(OCOREN_50)) {
    assert.equal(record.size, OCOREN_50_SIZE);
    let next = 1;
    for (const field of record.fields) {
      assert.equal(field.pos, next, `${record.id}.${field.name} começa em ${field.pos}, esperado ${next}`);
      next += field.size;
    }
    assert.equal(next - 1, OCOREN_50_SIZE, `registro ${record.id}`);
    assert.equal(new Set(record.fields.map((field) => field.name)).size, record.fields.length);
  }
  // Posições que o backend e o manual citam: código em 30, chegada em 165 e fim da descarga em 189.
  const field = (name) => OCOREN_50['542'].fields.find((item) => item.name === name);
  assert.deepEqual([field('codigo_ocorrencia').pos, field('chegada_destino_data').pos, field('termino_descarga_data').pos, field('saida_destino_hora').pos], [30, 165, 189, 209]);
});

test('formatRecord: alinha A e N, preenche vazios e recusa o que não cabe', () => {
  const line = formatRecord(OCOREN_50['541'], { cnpj_transportadora: '123', razao_social: 'Rota Sul' });
  assert.equal(line.length, OCOREN_50_SIZE);
  assert.equal(cut(line, 1, 3), '541');
  assert.equal(cut(line, 4, 14), '00000000000123');
  assert.equal(cut(line, 18, 50), 'Rota Sul'.padEnd(50, ' '));
  assert.equal(cut(line, 68, 183), ' '.repeat(183));
  assert.throws(() => formatRecord(OCOREN_50['541'], {}), EdiFormatError);
  assert.throws(() => formatRecord(OCOREN_50['541'], { cnpj_transportadora: '1'.repeat(15) }), EdiFormatError);
  assert.throws(() => formatRecord(OCOREN_50['541'], { cnpj_transportadora: '12A' }), EdiFormatError);
  assert.throws(() => formatRecord(OCOREN_50['541'], { cnpj_transportadora: '1', razao_social: 'x'.repeat(51) }), EdiFormatError);
  assert.throws(() => formatRecord(OCOREN_50['541'], { cnpj_transportadora: '1', razao_social: 'Rota → Sul' }), EdiFormatError);
});

test('Demo: a viagem descarregada vira OCOREN com a linha 001 levando chegada e fim da descarga', () => {
  const { trip, events, invoice, file } = openingFile({ unloaded: true });
  assert.equal(trip.phase, 'unloaded');
  assert.deepEqual(demoOccurrences(events, trip.id).map((item) => item.key), ['retirada', 'aproximacao', 'ligacao_nao_atendida', 'fila_doca', 'descarga']);
  assert.match(file.fileName, new RegExp(`^OCOREN_${DEMO_EDI.carrierCnpj}_\\d{8}\\.txt$`));
  assert.ok(file.text.endsWith('\r\n'));
  assert.ok(!/[^\x20-\x7e\r\n]/.test(file.text));
  const lines = file.text.split('\r\n').filter(Boolean);
  assert.deepEqual(lines.map((line) => line.slice(0, 3)), ['000', '540', '541', '542', '542', '542', '542', '542']);
  assert.ok(lines.every((line) => line.length === OCOREN_50_SIZE));

  const [header, document, carrier, ...occurrences] = lines;
  assert.equal(cut(header, 4, 35).trim(), DEMO_EDI.carrierName);
  assert.equal(cut(header, 39, 35).trim(), DEMO_EDI.shipperName);
  assert.equal(cut(header, 84, 12), `OCO50${cut(header, 74, 4)}001`);
  assert.equal(cut(document, 4, 14), `OCORR50${cut(header, 74, 4)}001`);
  assert.equal(cut(carrier, 4, 14), DEMO_EDI.carrierCnpj);
  assert.deepEqual(occurrences.map((line) => cut(line, 30, 3)), ['000', '098', '046', '044', '001']);
  assert.ok(occurrences.every((line) => cut(line, 4, 14) === DEMO_EDI.shipperCnpj && cut(line, 18, 3) === invoice.series && Number(cut(line, 21, 9)) === Number(invoice.number)));

  // Chegou às 20:40 da véspera e descarregou às 08:20: os dois horários vão em campos próprios do 542.
  const delivery = occurrences.at(-1);
  assert.deepEqual([cut(delivery, 165, 8), cut(delivery, 173, 4)], ['21112026', '2040']);
  assert.deepEqual([cut(delivery, 189, 8), cut(delivery, 197, 4)], ['22112026', '0820']);
  assert.deepEqual([cut(delivery, 33, 8), cut(delivery, 41, 4)], ['22112026', '0820']);
  assert.equal(cut(delivery, 177, 12), '0'.repeat(12));
  assert.equal(cut(delivery, 201, 12), '0'.repeat(12));
  // As outras linhas não carregam horários de doca.
  assert.ok(occurrences.slice(0, -1).every((line) => cut(line, 165, 48) === '0'.repeat(48)));
  assert.deepEqual(buildDemoOcoren({ events, tripId: trip.id, invoice }), file);
});

test('Demo: antes da descarga o arquivo já existe, sem a linha 001; viagem sem evento não gera arquivo', () => {
  const { file, events } = openingFile({ unloaded: false });
  const parsed = parseOcoren(file.text);
  assert.deepEqual(parsed.rows.map((row) => row.code), ['000', '098', '046', '044']);
  assert.ok(parsed.rows.every((row) => row.arrival === null && row.unloadEnd === null));
  assert.equal(buildDemoOcoren({ events, tripId: 'trip-inexistente', invoice: { series: '001', number: '1' } }), null);
  assert.equal(buildDemoOcoren({ events: [], tripId: 'trip-1', invoice: { series: '001', number: '1' } }), null);
});

test('parseOcoren: lê o 5.0 gerado e um 3.1 com a espera em texto livre', () => {
  const { file } = openingFile({ unloaded: true });
  const parsed = parseOcoren(file.text);
  assert.equal(parsed.layout, '5.0');
  assert.deepEqual([parsed.sender, parsed.recipient, parsed.carrierCnpj], [DEMO_EDI.carrierName, DEMO_EDI.shipperName, DEMO_EDI.carrierCnpj]);
  assert.deepEqual([parsed.lineCount, parsed.wrongSizeLines], [8, 0]);
  const delivery = parsed.rows.at(-1);
  assert.equal(delivery.code, OCOREN_50_CODES.descarga);
  assert.deepEqual(delivery.arrival, { date: '21/11/2026', time: '20:40' });
  assert.deepEqual(delivery.unloadEnd, { date: '22/11/2026', time: '08:20' });
  assert.deepEqual([delivery.unloadStart, delivery.exit], [null, null]);
  assert.equal(delivery.raw.length, OCOREN_50_SIZE);
  assert.equal(parseOcoren(`${file.text}542 curto\r\n`).wrongSizeLines, 1);
  // O nome refeito do conteúdo (CNPJ do 541 + data e hora do 000) é o mesmo que a Demo dá ao arquivo.
  assert.equal(parsed.suggestedName, file.fileName);
  // Viagem sem ocorrência no backend: só 000, 540 e 541. O layout e o nome continuam legíveis.
  const headerOnly = parseOcoren(file.text.split('\r\n').slice(0, 3).join('\r\n'));
  assert.deepEqual([headerOnly.layout, headerOnly.rows.length, headerOnly.lineCount, headerOnly.suggestedName], ['5.0', 0, 3, file.fileName]);

  // 3.1 (120 posições): código com 2 dígitos em 29, data+hora em 31 e texto livre em 45.
  const fixed = (parts) => parts.reduce((line, [pos, value]) => line.slice(0, pos - 1) + value + line.slice(pos - 1 + value.length), ' '.repeat(OCOREN_31_SIZE));
  const old = [
    fixed([[1, '000'], [4, 'TRANSPORTADORA ROTA SUL LTDA'], [39, 'DISTRIBUIDORA ABC LTDA']]),
    fixed([[1, '340'], [4, 'OCORR312211001']]),
    fixed([[1, '341'], [4, '12345678000195']]),
    fixed([[1, '342'], [4, '11222333000181'], [18, '001'], [21, '00482913'], [29, '01'], [31, '221120260820'], [45, 'ESPERA 11H40']]),
  ].join('\r\n');
  const parsedOld = parseOcoren(old);
  assert.equal(parsedOld.layout, '3.1');
  assert.deepEqual(parsedOld.rows.map((row) => [row.code, row.occurredAt, row.freeText, row.arrival]), [['001', { date: '22/11/2026', time: '08:20' }, 'ESPERA 11H40', null]]);
  assert.equal(parsedOld.carrierCnpj, '12345678000195');
  // Sem data e hora no 000 não dá para refazer o nome; com elas, o 3.1 usa as mesmas posições do 5.0.
  assert.equal(parsedOld.suggestedName, null);
  const dated = parseOcoren(old.replace(old.slice(0, OCOREN_31_SIZE), fixed([[1, '000'], [4, 'TRANSPORTADORA ROTA SUL LTDA'], [39, 'DISTRIBUIDORA ABC LTDA'], [74, '281126'], [80, '0243']])));
  assert.equal(dated.suggestedName, 'OCOREN_12345678000195_28110243.txt');
  assert.equal(parsedOld.wrongSizeLines, 0);
  assert.deepEqual(parseOcoren(''), { layout: null, sender: '', recipient: '', carrierCnpj: '', suggestedName: null, rows: [], lineCount: 0, wrongSizeLines: 0 });
});

test('todo código conhecido tem descrição nos dois idiomas, e os que a Demo emite são conhecidos', () => {
  for (const code of KNOWN_OCOREN_CODES) {
    assert.equal(typeof ediPt.codes[code], 'string', code);
    assert.equal(typeof ediEn.codes[code], 'string', code);
  }
  assert.deepEqual(Object.keys(ediEn.codes).sort(), [...KNOWN_OCOREN_CODES].sort());
  for (const code of Object.values(OCOREN_50_CODES)) assert.ok(KNOWN_OCOREN_CODES.includes(code), code);
});

test('API: lista parceiros e baixa o OCOREN com um caractere por byte, sem repetir o pedido', async () => {
  const urls = [];
  const body = Uint8Array.from(`000${'Ç'.padEnd(247, ' ')}\r\n`, (character) => character.charCodeAt(0));
  const api = new ApiClient('https://backend.fixture.invalid/api', {
    fetch: async (url) => {
      urls.push(String(url));
      if (String(url).endsWith('/edi/parceiros')) {
        return new Response(JSON.stringify([{ id: 1, empresa_id: 1, nome: 'Intelipost (OCOREN 5.0)', layout: 'ocoren-5.0', depara: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(body, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="OCOREN_12345678000195_22110820.txt"' } });
    },
  });
  const [partner] = await api.listEdiPartners();
  assert.deepEqual([partner.id, partner.layout], [1, 'ocoren-5.0']);
  const file = await api.downloadOcoren(7, partner.id);
  assert.equal(file.fileName, 'OCOREN_12345678000195_22110820.txt');
  assert.equal(file.text.length, body.length);
  assert.equal(file.text.charCodeAt(3), 0xc7);
  assert.deepEqual(urls, ['https://backend.fixture.invalid/api/edi/parceiros', 'https://backend.fixture.invalid/api/rotas/7/ocoren?parceiro=1']);

  // Entre origens o navegador pode esconder o Content-Disposition: sem nome confiável, o cliente devolve null e o cartão refaz o nome pelo conteúdo.
  const hidden = new ApiClient('/api', { fetch: async () => new Response('000', { status: 200, headers: { 'Content-Type': 'text/plain' } }) });
  assert.equal((await hidden.downloadOcoren(7, 1)).fileName, null);
  const unsafe = new ApiClient('/api', { fetch: async () => new Response('000', { status: 200, headers: { 'Content-Type': 'text/plain', 'Content-Disposition': 'attachment; filename="../x.txt"' } }) });
  assert.equal((await unsafe.downloadOcoren(7, 1)).fileName, null);
});

test('API: recusa resposta que não é texto, parceiro inválido e IDs que mudariam o caminho', async () => {
  const json = new ApiClient('/api', { fetch: async () => new Response('{"erro":"fixture"}', { status: 200, headers: { 'Content-Type': 'application/json' } }) });
  await assert.rejects(json.downloadOcoren(1, 1), isApiError('invalid_response', undefined));
  const badPartner = new ApiClient('/api', { fetch: async () => new Response(JSON.stringify([{ id: 0, nome: 'x', layout: 'ocoren-5.0' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }) });
  await assert.rejects(badPartner.listEdiPartners(), isApiError('invalid_response', undefined));
  let requests = 0;
  const conflict = new ApiClient('/api', { fetch: async () => { requests += 1; return new Response('fixture-private', { status: 409 }); } });
  await assert.rejects(conflict.downloadOcoren(1, 1), isApiError('http_error', 409));
  assert.equal(requests, 1);
  assert.throws(() => conflict.downloadOcoren('../1', 1), isApiError('invalid_id', undefined));
  assert.throws(() => conflict.downloadOcoren(1, '1&x=2'), isApiError('invalid_id', undefined));
  assert.equal(requests, 1);
});

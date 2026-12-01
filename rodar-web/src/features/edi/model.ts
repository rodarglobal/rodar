import type { DossierEvent } from '../../types/dossier.js';

/**
 * OCOREN: o arquivo de ocorrências de entrega que a transportadora manda ao embarcador (EDI PROCEDA).
 *
 * No modo API o arquivo vem pronto do backend (`GET /rotas/{id}/ocoren`). Aqui ficam a leitura, usada
 * na prévia dos dois modos, e o gerador local da Demo, que espelha o layout 5.0 do rodar-backend
 * (`backend/app/conectores/edi/layouts/ocoren_50.py` e `motor.py`). Mudou lá, muda aqui.
 */

export type EdiFieldType = 'A' | 'N';

export interface EdiField {
  name: string;
  /** Posição inicial no registro, base 1, como nos manuais. */
  pos: number;
  size: number;
  /** A: alinhado à esquerda com espaços. N: alinhado à direita com zeros. */
  type: EdiFieldType;
  required: boolean;
}

export interface EdiRecord {
  id: string;
  size: number;
  fields: EdiField[];
}

export const OCOREN_50_SIZE = 250;
export const OCOREN_31_SIZE = 120;

type FieldSpec = [name: string, pos: number, size: number, type: EdiFieldType, required?: boolean];
const record = (id: string, specs: FieldSpec[]): EdiRecord => ({
  id, size: OCOREN_50_SIZE,
  fields: specs.map(([name, pos, size, type, required = false]) => ({ name, pos, size, type, required })),
});

/** Registros 000, 540, 541 e 542 do OCOREN 5.0, na mesma ordem e posições do backend. */
export const OCOREN_50 = {
  '000': record('000', [
    ['identificador', 1, 3, 'N', true], ['remetente', 4, 35, 'A', true], ['destinatario', 39, 35, 'A', true],
    ['data', 74, 6, 'N', true], ['hora', 80, 4, 'N', true], ['intercambio', 84, 12, 'A', true], ['filler', 96, 155, 'A'],
  ]),
  '540': record('540', [['identificador', 1, 3, 'N', true], ['documento', 4, 14, 'A', true], ['filler', 18, 233, 'A']]),
  '541': record('541', [
    ['identificador', 1, 3, 'N', true], ['cnpj_transportadora', 4, 14, 'N', true], ['razao_social', 18, 50, 'A'], ['filler', 68, 183, 'A'],
  ]),
  '542': record('542', [
    ['identificador', 1, 3, 'N', true], ['cnpj_emissor_nf', 4, 14, 'N', true], ['serie_nf', 18, 3, 'A'], ['numero_nf', 21, 9, 'N', true],
    ['codigo_ocorrencia', 30, 3, 'N', true], ['data_ocorrencia', 33, 8, 'N', true], ['hora_ocorrencia', 41, 4, 'N'],
    ['codigo_observacao', 45, 2, 'N'], ['romaneio', 47, 20, 'A'],
    ['identificacao_embarque_1', 67, 20, 'A'], ['identificacao_embarque_2', 87, 20, 'A'], ['identificacao_embarque_3', 107, 20, 'A'],
    ['filial_conhecimento', 127, 10, 'A'], ['serie_conhecimento', 137, 5, 'A'], ['numero_conhecimento', 142, 12, 'A'],
    ['tipo_entrega', 154, 1, 'A'], ['codigo_empresa', 155, 5, 'A'], ['filial_emissora_nf', 160, 5, 'A'],
    ['chegada_destino_data', 165, 8, 'N'], ['chegada_destino_hora', 173, 4, 'N'],
    ['inicio_descarga_data', 177, 8, 'N'], ['inicio_descarga_hora', 185, 4, 'N'],
    ['termino_descarga_data', 189, 8, 'N'], ['termino_descarga_hora', 197, 4, 'N'],
    ['saida_destino_data', 201, 8, 'N'], ['saida_destino_hora', 209, 4, 'N'],
    ['cnpj_devolucao', 213, 14, 'N'], ['serie_devolucao', 227, 3, 'A'], ['numero_devolucao', 230, 9, 'N'], ['filler', 239, 12, 'A'],
  ]),
} as const satisfies Record<string, EdiRecord>;

export class EdiFormatError extends Error {}

/** Um registro de largura fixa. Valor que não cabe ou obrigatório ausente é erro, nunca truncamento. */
export function formatRecord(spec: EdiRecord, values: Record<string, string | number | null | undefined>): string {
  const line = spec.fields.map((field) => {
    const raw = field.name === 'identificador' ? spec.id : values[field.name];
    if (raw === undefined || raw === null || raw === '') {
      if (field.required) throw new EdiFormatError(`campo obrigatório ausente: ${field.name}`);
      return (field.type === 'N' ? '0' : ' ').repeat(field.size);
    }
    const value = String(raw);
    if (field.type === 'N' && !/^\d+$/.test(value)) throw new EdiFormatError(`${field.name}: ${value} não é numérico`);
    // O backend grava em cp1252; a Demo só emite caracteres de um byte.
    if (field.type === 'A' && /[^\x20-\xFF]/.test(value)) throw new EdiFormatError(`${field.name}: caractere fora do cp1252`);
    if (value.length > field.size) throw new EdiFormatError(`${field.name}: ${value.length} posições, cabem ${field.size}`);
    return field.type === 'N' ? value.padStart(field.size, '0') : value.padEnd(field.size, ' ');
  }).join('');
  if (line.length !== spec.size) throw new EdiFormatError(`registro ${spec.id} com ${line.length} posições, esperado ${spec.size}`);
  return line;
}

export type OcorenEventKey = 'retirada' | 'aproximacao' | 'descarga' | 'nao_recebe_hoje' | 'ligacao_nao_atendida' | 'fila_doca';

/** De-Para padrão do backend para o 5.0 (`conectores/edi/codigos.py`), só os eventos que a Demo emite. */
export const OCOREN_50_CODES: Record<OcorenEventKey, string> = {
  retirada: '000', aproximacao: '098', descarga: '001', nao_recebe_hoje: '091', ligacao_nao_atendida: '046', fila_doca: '044',
};

/** Códigos com descrição traduzida em `edi.codes`; os demais aparecem só pelo número. */
export const KNOWN_OCOREN_CODES = ['000', '001', '005', '027', '044', '046', '053', '058', '076', '078', '079', '091', '098'] as const;

/** Mesmos identificadores FICTÍCIOS do seed do backend, para a Demo e a API mostrarem o mesmo arquivo de exemplo. */
export const DEMO_EDI = {
  carrierName: 'Transportadora Rota Sul Ltda',
  carrierCnpj: '12345678000195',
  shipperName: 'Distribuidora ABC Ltda',
  shipperCnpj: '11222333000181',
  sequence: 1,
} as const;

export interface OcorenFile {
  fileName: string;
  text: string;
}

const pad = (value: number, size = 2) => String(value).padStart(size, '0');

/** Data e hora locais do evento, nos formatos que o layout pede. */
function stamp(iso: string) {
  const date = new Date(iso);
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const hhmm = pad(date.getHours()) + pad(date.getMinutes());
  return { ddmmyyyy: `${day}${month}${date.getFullYear()}`, ddmmyy: `${day}${month}${pad(date.getFullYear() % 100)}`, ddmm: `${day}${month}`, hhmm };
}

interface DemoOccurrence {
  key: OcorenEventKey;
  at: string;
  arrivedAt?: string;
  unloadedAt?: string;
}

/** Eventos da viagem na Demo → ocorrências do OCOREN, em ordem cronológica (mesma regra do `fonte.py`). */
export function demoOccurrences(events: readonly DossierEvent[], tripId: string): DemoOccurrence[] {
  // O feed vem do mais recente para o mais antigo; a ordenação estável preserva a ordem dentro do mesmo minuto.
  const own = events.filter((event) => event.tripId === tripId).slice().reverse()
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const arrival = own.find((event) => event.type === 'ArrivalRegistered');
  const occurrences: DemoOccurrence[] = [];
  let pickedUp = false;
  let approached = false;
  for (const event of own) {
    if (event.type === 'PickupConfirmed' && !pickedUp) { pickedUp = true; occurrences.push({ key: 'retirada', at: event.occurredAt }); }
    else if (event.type === 'ApproachDetected' && !approached) { approached = true; occurrences.push({ key: 'aproximacao', at: event.occurredAt }); }
    else if (event.type === 'ReceiverCallResult' && event.payload.resultCode === 'next_day') occurrences.push({ key: 'nao_recebe_hoje', at: event.occurredAt });
    else if (event.type === 'ReceiverCallResult' && event.payload.answered === false) occurrences.push({ key: 'ligacao_nao_atendida', at: event.occurredAt });
    else if (event.type === 'OccurrenceCreated' && event.payload.messageKey === 'occurrences.gateQueue') occurrences.push({ key: 'fila_doca', at: event.occurredAt });
    else if (event.type === 'UnloadConfirmed') occurrences.push({ key: 'descarga', at: event.occurredAt, arrivedAt: arrival?.occurredAt, unloadedAt: event.occurredAt });
  }
  return occurrences;
}

/**
 * Arquivo OCOREN 5.0 da Demo. A hora de geração é a do último evento da viagem, para o mesmo estado
 * produzir sempre o mesmo arquivo. Devolve `null` enquanto a viagem não tem nenhuma ocorrência.
 */
export function buildDemoOcoren({ events, tripId, invoice }: {
  events: readonly DossierEvent[];
  tripId: string;
  invoice: { series: string; number: string };
}): OcorenFile | null {
  const occurrences = demoOccurrences(events, tripId);
  const last = occurrences.at(-1);
  if (!last) return null;
  const generated = stamp(last.at);
  const sequence = pad(DEMO_EDI.sequence, 3);
  const lines = [
    formatRecord(OCOREN_50['000'], {
      remetente: DEMO_EDI.carrierName, destinatario: DEMO_EDI.shipperName, data: generated.ddmmyy, hora: generated.hhmm,
      intercambio: `OCO50${generated.ddmm}${sequence}`,
    }),
    formatRecord(OCOREN_50['540'], { documento: `OCORR50${generated.ddmm}${sequence}` }),
    formatRecord(OCOREN_50['541'], { cnpj_transportadora: DEMO_EDI.carrierCnpj, razao_social: DEMO_EDI.carrierName }),
    ...occurrences.map((occurrence) => {
      const at = stamp(occurrence.at);
      const arrived = occurrence.arrivedAt ? stamp(occurrence.arrivedAt) : null;
      const unloaded = occurrence.unloadedAt ? stamp(occurrence.unloadedAt) : null;
      return formatRecord(OCOREN_50['542'], {
        cnpj_emissor_nf: DEMO_EDI.shipperCnpj, serie_nf: invoice.series, numero_nf: invoice.number,
        codigo_ocorrencia: OCOREN_50_CODES[occurrence.key], data_ocorrencia: at.ddmmyyyy, hora_ocorrencia: at.hhmm,
        chegada_destino_data: arrived?.ddmmyyyy, chegada_destino_hora: arrived?.hhmm,
        termino_descarga_data: unloaded?.ddmmyyyy, termino_descarga_hora: unloaded?.hhmm,
      });
    }),
  ];
  return { fileName: `OCOREN_${DEMO_EDI.carrierCnpj}_${generated.ddmm}${generated.hhmm}.txt`, text: `${lines.join('\r\n')}\r\n` };
}

export interface OcorenMoment {
  /** DD/MM/AAAA */
  date: string;
  /** HH:MM */
  time: string;
}

export interface OcorenRow {
  /** Sempre com três dígitos, inclusive no 3.1 ("01" vira "001"). */
  code: string;
  occurredAt: OcorenMoment | null;
  arrival: OcorenMoment | null;
  unloadStart: OcorenMoment | null;
  unloadEnd: OcorenMoment | null;
  exit: OcorenMoment | null;
  /** Só o 3.1 tem texto livre; é onde a espera aparece nesse layout. */
  freeText: string;
  raw: string;
}

export interface ParsedOcoren {
  layout: '5.0' | '3.1' | null;
  sender: string;
  recipient: string;
  carrierCnpj: string;
  /**
   * `OCOREN_<CNPJ>_<DDMMHHMM>.txt`, refeito do CNPJ da transportadora e da data e hora do registro 000.
   * Entre origens o navegador esconde o nome que o backend manda; este sai do próprio arquivo.
   */
  suggestedName: string | null;
  rows: OcorenRow[];
  lineCount: number;
  /** Linhas com tamanho diferente do layout; o arquivo é mostrado mesmo assim. */
  wrongSizeLines: number;
}

const cut = (line: string, pos: number, size: number) => line.slice(pos - 1, pos - 1 + size);

function moment(date: string, time: string): OcorenMoment | null {
  if (!/^\d{8}$/.test(date) || /^0+$/.test(date)) return null;
  const clock = /^\d{4}$/.test(time) ? `${time.slice(0, 2)}:${time.slice(2)}` : '';
  return { date: `${date.slice(0, 2)}/${date.slice(2, 4)}/${date.slice(4)}`, time: clock };
}

/** Lê um OCOREN 5.0 ou 3.1 para a prévia. Não valida o arquivo: quem valida é o backend (`POST /edi/validar`). */
export function parseOcoren(text: string): ParsedOcoren {
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
  const is50 = lines.some((line) => line.startsWith('542') || line.startsWith('540'));
  const is31 = !is50 && lines.some((line) => line.startsWith('342') || line.startsWith('340'));
  const layout = is50 ? '5.0' : is31 ? '3.1' : null;
  const size = is50 ? OCOREN_50_SIZE : OCOREN_31_SIZE;
  const header = lines.find((line) => line.startsWith('000')) ?? '';
  const carrier = lines.find((line) => line.startsWith(is50 ? '541' : '341')) ?? '';
  const rows: OcorenRow[] = lines.filter((line) => line.startsWith(is50 ? '542' : '342')).map((line) => is50 ? {
    code: cut(line, 30, 3),
    occurredAt: moment(cut(line, 33, 8), cut(line, 41, 4)),
    arrival: moment(cut(line, 165, 8), cut(line, 173, 4)),
    unloadStart: moment(cut(line, 177, 8), cut(line, 185, 4)),
    unloadEnd: moment(cut(line, 189, 8), cut(line, 197, 4)),
    exit: moment(cut(line, 201, 8), cut(line, 209, 4)),
    freeText: '', raw: line,
  } : {
    code: cut(line, 29, 2).padStart(3, '0'),
    occurredAt: moment(cut(line, 31, 8), cut(line, 39, 4)),
    arrival: null, unloadStart: null, unloadEnd: null, exit: null,
    freeText: cut(line, 45, 70).trim(), raw: line,
  });
  const carrierCnpj = cut(carrier, 4, 14).trim();
  // Registro 000, igual nos dois layouts: data DDMMAA em 74 e hora HHMM em 80.
  const generated = cut(header, 74, 4) + cut(header, 80, 4);
  return {
    layout, sender: cut(header, 4, 35).trim(), recipient: cut(header, 39, 35).trim(), carrierCnpj,
    suggestedName: /^\d{14}$/.test(carrierCnpj) && /^\d{8}$/.test(generated) ? `OCOREN_${carrierCnpj}_${generated}.txt` : null,
    rows, lineCount: lines.length, wrongSizeLines: layout ? lines.filter((line) => line.length !== size).length : 0,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { extractBrazilianMobile, formatBrazilianMobile, formatMobileInput, normalizeBrazilianMobile, receiverCallRecap } from '../.cache/tests/features/receiver-call/model.js';

test('aceita celular brasileiro com DDD, com ou sem +55, e devolve E.164', () => {
  assert.equal(normalizeBrazilianMobile('(31) 99157-0000'), '+5531991570000');
  assert.equal(normalizeBrazilianMobile('+55 11 91234-5678'), '+5511912345678');
  assert.equal(normalizeBrazilianMobile('5511912345678'), '+5511912345678');
  // Como o visitante costuma digitar: só DDD + número, tudo junto; ou com o 0 antes do DDD.
  assert.equal(normalizeBrazilianMobile('11912345678'), '+5511912345678');
  assert.equal(normalizeBrazilianMobile('011912345678'), '+5511912345678');
});

test('campo de celular: +55 fixo fora, máscara enquanto digita e nada além de 11 dígitos', () => {
  const typed = [...'11912345678'].reduce((value, digit) => formatMobileInput(value + digit), '');
  assert.equal(typed, '(11) 91234-5678');
  assert.equal(normalizeBrazilianMobile(typed), '+5511912345678');
  assert.equal(formatMobileInput('1'), '(1');
  assert.equal(formatMobileInput('(11) 9'), '(11) 9');
  assert.equal(formatMobileInput('(11) '), '(11', 'apagar o dígito depois do DDD não trava no espaço');
  assert.equal(formatMobileInput('(11) 91234-'), '(11) 91234', 'nem no hífen');
  assert.equal(formatMobileInput('+55 11 91234-5678'), '(11) 91234-5678');
  assert.equal(formatMobileInput('011912345678'), '(11) 91234-5678');
  assert.equal(formatMobileInput('(11) 91234-56789'), '(11) 91234-5678');
  assert.equal(formatMobileInput('abc'), '');
});

test('recusa fixo, celular sem o 9, DDD inválido e número estrangeiro', () => {
  for (const invalid of ['(31) 3157-0000', '+55 31 9157-4782', '(01) 99157-0000', '+1 415 555 0100', '']) {
    assert.equal(normalizeBrazilianMobile(invalid), null, invalid);
  }
});

test('acha o celular dito em voz alta, em dígitos ou por extenso', () => {
  assert.equal(extractBrazilianMobile('meu número é 31 99157-0000'), '+5531991570000');
  assert.equal(extractBrazilianMobile('onze, nove nove oito sete seis, cinco quatro três dois'), '+5511998765432');
  assert.equal(extractBrazilianMobile('trinta e um nove nove um cinco sete zero zero zero zero'), '+5531991570000');
  assert.equal(extractBrazilianMobile('vinte nove meia meia meia meia um dois três quatro'), '+5520966661234');
  assert.equal(extractBrazilianMobile('it is eleven… one one nine eight seven six five four three two one'), '+5511987654321');
});

test('número em duas falas e correção: vale a fala mais recente com o número inteiro', () => {
  assert.equal(extractBrazilianMobile('31 99157 | 0000'), '+5531991570000');
  assert.equal(extractBrazilianMobile('31 99157-0000 | não, é 31 99157-1111'), '+5531991571111');
});

test('sem celular válido na fala não inventa número', () => {
  for (const heard of ['', 'pular', 'meu fixo é 31 3157-0000', 'um dois três']) {
    assert.equal(extractBrazilianMobile(heard), null, heard);
  }
});

test('formata o celular para conferir na tela', () => {
  assert.equal(formatBrazilianMobile('+5531991570000'), '(31) 99157-0000');
});

test('depois da ligação do tour, o resumo traz as palavras do recebedor e o que ficou registrado', () => {
  assert.deepEqual(receiverCallRecap({ lines: ['Doca um que pode ser daqui a uma hora'], dock: '1', time: 'daqui a uma hora', noAnswer: false }),
    { noAnswer: false, said: 'Doca um que pode ser daqui a uma hora', dock: '1', time: 'daqui a uma hora' });
  assert.equal(receiverCallRecap({ lines: [' Pode chegar ', 'Doca 1'], dock: null, time: null, noAnswer: false }).said, 'Pode chegar Doca 1');
  assert.equal(receiverCallRecap({ lines: [], dock: null, time: null, noAnswer: true }).noAnswer, true);
  // Falou e depois caiu: conta o que ele disse, não "não respondeu".
  assert.equal(receiverCallRecap({ lines: ['Doca 2'], dock: null, time: null, noAnswer: true }).noAnswer, false);
  const long = receiverCallRecap({ lines: ['palavra '.repeat(60)], dock: null, time: null, noAnswer: false }, 40).said;
  assert.ok(long.endsWith('…') && long.length <= 41 && !long.includes('palavr…'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticipantKind } from 'livekit-client';
import { hasLiveVoiceAgent } from '../.cache/tests/services/livekit/agent.js';

test('voz ao vivo só reconhece participante do tipo agente', () => {
  assert.equal(hasLiveVoiceAgent([]), false);
  assert.equal(hasLiveVoiceAgent([{ kind: ParticipantKind.STANDARD }, { kind: ParticipantKind.SIP }]), false);
  assert.equal(hasLiveVoiceAgent([{ kind: ParticipantKind.STANDARD }, { kind: ParticipantKind.AGENT }]), true);
  assert.equal(hasLiveVoiceAgent(new Map([['agent', { kind: ParticipantKind.AGENT }]]).values()), true);
});

test('tour só confia na confirmação de fala do agente que anuncia o atributo', async () => {
  const { agentConfirmsSpeech, CONFIRMS_SPEECH_ATTRIBUTE } = await import('../.cache/tests/services/livekit/agent.js');
  assert.equal(agentConfirmsSpeech([{ kind: ParticipantKind.AGENT, attributes: {} }]), false);
  assert.equal(agentConfirmsSpeech([{ kind: ParticipantKind.STANDARD, attributes: { [CONFIRMS_SPEECH_ATTRIBUTE]: '1' } }]), false);
  assert.equal(agentConfirmsSpeech([{ kind: ParticipantKind.AGENT, attributes: { [CONFIRMS_SPEECH_ATTRIBUTE]: '1' } }]), true);
});

test('confirmação de fala lida do canal de controle', async () => {
  const { spokenSpeechId } = await import('../.cache/tests/services/livekit/agent.js');
  const packet = (value) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  assert.equal(spokenSpeechId(packet({ event: 'spoken', id: 'fala-3', ok: true, interrupted: false })), 'fala-3');
  assert.equal(spokenSpeechId(packet({ action: 'speak', text: 'oi', id: 'fala-3' })), null);
  assert.equal(spokenSpeechId(packet({ event: 'spoken', id: 3 })), null);
  assert.equal(spokenSpeechId(packet('não é json')), null);
});

test('voz indisponível: só o agente anuncia, e sem crédito vira aviso próprio', async () => {
  const { agentVoiceFailure, VOICE_UNAVAILABLE_ATTRIBUTE } = await import('../.cache/tests/services/livekit/agent.js');
  assert.equal(agentVoiceFailure([{ kind: ParticipantKind.AGENT, attributes: {} }]), null);
  assert.equal(agentVoiceFailure([{ kind: ParticipantKind.STANDARD, attributes: { [VOICE_UNAVAILABLE_ATTRIBUTE]: 'sem_credito' } }]), null);
  assert.equal(agentVoiceFailure([{ kind: ParticipantKind.AGENT, attributes: { [VOICE_UNAVAILABLE_ATTRIBUTE]: 'sem_credito' } }]), 'no_credit');
  assert.equal(agentVoiceFailure([{ kind: ParticipantKind.AGENT, attributes: { [VOICE_UNAVAILABLE_ATTRIBUTE]: 'erro' } }]), 'agent_failed');
});

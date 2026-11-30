import { ParticipantKind } from 'livekit-client';

export function hasLiveVoiceAgent(participants: Iterable<{ kind: ParticipantKind }>) {
  return Array.from(participants).some((participant) => participant.kind === ParticipantKind.AGENT);
}

/** Atributo que o agente publica quando confirma as falas pedidas com id (`rodar.control`). */
export const CONFIRMS_SPEECH_ATTRIBUTE = 'rodar.fala_confirmada';

export function agentConfirmsSpeech(participants: Iterable<{ kind: ParticipantKind; attributes: Readonly<Record<string, string>> }>) {
  return Array.from(participants).some((participant) =>
    participant.kind === ParticipantKind.AGENT && participant.attributes[CONFIRMS_SPEECH_ATTRIBUTE] === '1');
}

/** Id da fala confirmada pelo agente (`{event: 'spoken', id}`), ou null para qualquer outro pacote. */
export function spokenSpeechId(payload: Uint8Array): string | null {
  try {
    const message = JSON.parse(new TextDecoder().decode(payload)) as { event?: unknown; id?: unknown };
    return message.event === 'spoken' && typeof message.id === 'string' ? message.id : null;
  } catch {
    return null;
  }
}

/** Atributo que o agente publica quando a voz cai sem volta, logo antes de sair da sala. */
export const VOICE_UNAVAILABLE_ATTRIBUTE = 'rodar.voz_indisponivel';
export type AgentVoiceFailure = 'no_credit' | 'agent_failed';

/** Motivo da voz indisponível anunciado por algum agente da sala, ou null. */
export function agentVoiceFailure(participants: Iterable<{ kind: ParticipantKind; attributes: Readonly<Record<string, string>> }>): AgentVoiceFailure | null {
  const agent = Array.from(participants).find((participant) =>
    participant.kind === ParticipantKind.AGENT && participant.attributes[VOICE_UNAVAILABLE_ATTRIBUTE]);
  if (!agent) return null;
  return agent.attributes[VOICE_UNAVAILABLE_ATTRIBUTE] === 'sem_credito' ? 'no_credit' : 'agent_failed';
}

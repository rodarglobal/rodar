/** Mesmos parâmetros do app mobile (docs/REGRAS-DE-NEGOCIO.md). */
export const BUSINESS = {
  franchiseHours: 5,
  stayRatePerTonHour: 2.5,
  maxCcoAttempts: 3,
  ccoAttemptIntervalMin: 20,
  approachKm: 8,
} as const;

/** Premissas da calculadora pública de estadia (home): dias úteis por mês. */
export const LANDING_CALCULATOR = {
  workingDaysPerMonth: 22,
} as const;

/**
 * Viagem de exemplo da primeira tela da home (dados FICTÍCIOS). Horários em minutos desde 00:00 do dia
 * da chegada. A espera de 11h40 é o tempo de descarga em centros de distribuição no IER 2025 (IPTC/SETCESP).
 */
export const LANDING_EXAMPLE = {
  capacityTons: 30,
  noticeAtMin: 19 * 60 + 55,
  windowStartMin: 20 * 60,
  windowEndMin: 22 * 60,
  arrivedAtMin: 20 * 60 + 40,
  waitedMin: 11 * 60 + 40,
} as const;

/** Relógio simulado na velocidade 1x: 2 s real = 1 min (eventos e veículos mais lentos que o 1 s = 1 min original). */
export const SIM_MINUTES_PER_SECOND = 0.5;

/** Multiplicadores de velocidade oferecidos no painel "Controles da demo (simulação)". */
export const SIMULATION_SPEED_OPTIONS = [0.5, 1, 2] as const;

/** Velocidade inicial da demo: um dos valores de SIMULATION_SPEED_OPTIONS. */
export const DEFAULT_SIMULATION_SPEED: (typeof SIMULATION_SPEED_OPTIONS)[number] = 1;

export const SIMULATION = {
  seed: 42,
  startHour: 8,
  speedKmh: 70,
  nextTripAfterMin: 30,
  operatorResponsiveness: 0.35,
  occurrenceRatePerMin: 0.01,
  nextDayAnswerRate: 0.12,
  feedLimit: 200,
} as const;

/**
 * Cena de abertura da Demo: um caminhão já parado no recebedor quando o painel abre, para a
 * estadia aparecer no primeiro segundo em vez de depois da franquia inteira. Reproduz o exemplo
 * do README: carreta de 30 t que espera 11h40 num CD = 7 h além da franquia = R$ 525.
 */
export const OPENING_SCENE = {
  /** Índice em PLATES: caminhão de 30 t cujo primeiro destino é o CD. */
  tripIndex: 2,
  /** Minutos já esperados quando a Demo abre (11h20). */
  waitedMin: 680,
  /** Minutos simulados até a descarga; a espera fecha em 11h40. */
  unloadInMin: 20,
  /** Minutos entre o aviso de aproximação e a chegada (8 km a 70 km/h). */
  approachLeadMin: 7,
  /** Minutos depois da chegada em que o operador assumiu a Task. */
  acknowledgedAfterMin: 12,
  /** Minutos depois da chegada em que o motorista relatou a fila na portaria. */
  gateQueueAfterMin: 45,
} as const;

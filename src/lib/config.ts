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

import { BUSINESS, LANDING_CALCULATOR, LANDING_EXAMPLE } from '../../lib/config.js';
import { stayValue } from '../../utils/stay.js';

export type LoaderPhase = 'loading' | 'exit' | 'done';
export type LoaderStage = 'routes' | 'fleet' | 'cco' | 'ready';

/** Tempo mínimo do contador: evita um salto direto de 0 para 100 quando os arquivos já estão em cache. */
export const LOADER_MIN_MS = 1800;
/** Limite de segurança: um arquivo lento não prende o visitante na tela de carregamento. */
export const LOADER_MAX_MS = 8000;
/** Pausa em 100 antes da saída. */
export const LOADER_HOLD_MS = 350;
/** Duração da saída (o anel encolhe até o símbolo RODAR da abertura). */
export const LOADER_EXIT_MS = 1000;
/** Intervalo mínimo entre atualizações visíveis do contador. */
export const LOADER_STEP_MS = 60;
/** Marcações do anel. */
export const LOADER_TICKS = 120;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Percentual-alvo do contador: o progresso real dos arquivos, limitado por um piso de tempo.
 * Só chega a 100 quando os arquivos terminaram E o tempo mínimo passou, ou quando o limite de segurança expira.
 */
export function loaderTarget(realFraction: number, elapsedMs: number, minMs = LOADER_MIN_MS, maxMs = LOADER_MAX_MS): number {
  if (elapsedMs >= maxMs) return 100;
  const real = clamp(Number.isFinite(realFraction) ? realFraction : 0, 0, 1) * 100;
  const time = minMs <= 0 ? 100 : clamp((elapsedMs / minMs) * 100, 0, 100);
  return Math.floor(Math.min(real, time));
}

/** Próximo valor exibido: só avança, em passos visíveis, e nunca ultrapassa o alvo. */
export function nextDisplayed(shown: number, target: number): number {
  if (target <= shown) return shown;
  const step = Math.max(1, Math.ceil((target - shown) * 0.18));
  return Math.min(target, shown + step);
}

export function loaderStage(progress: number): LoaderStage {
  if (progress >= 100) return 'ready';
  if (progress > 70) return 'cco';
  if (progress > 35) return 'fleet';
  return 'routes';
}

export function formatCounter(progress: number): string {
  return String(Math.floor(clamp(Number.isFinite(progress) ? progress : 0, 0, 100))).padStart(2, '0');
}

/** Padrão de traços que desenha LOADER_TICKS marcações num círculo de raio `radius`. */
export function tickDashArray(radius: number, ticks = LOADER_TICKS, tickWidth = 1.2): string {
  const period = (2 * Math.PI * radius) / ticks;
  return `${tickWidth} ${(period - tickWidth).toFixed(3)}`;
}

export type FleetInputs = {
  trucks: number;
  deliveriesPerDay: number;
  /** Fração (0–1) das entregas que passam da franquia. */
  lateShare: number;
  /** Horas além da franquia, em média, por entrega atrasada. */
  extraHours: number;
  loadTons: number;
};

/**
 * Estimativa da calculadora da home (Demo): a estadia por entrega vem de
 * `stayValue` (R5), aqui só se multiplica pelo volume mensal.
 */
export function fleetRecovery(inputs: FleetInputs) {
  const monthlyDeliveries = inputs.trucks * inputs.deliveriesPerDay * LANDING_CALCULATOR.workingDaysPerMonth;
  const lateDeliveries = Math.round(monthlyDeliveries * clamp(inputs.lateShare, 0, 1));
  const stoppedHours = lateDeliveries * inputs.extraHours;
  const perDelivery = stayValue((BUSINESS.franchiseHours + inputs.extraHours) * 60, inputs.loadTons);
  const monthly = lateDeliveries * perDelivery;
  return { lateDeliveries, stoppedHours, perDelivery, monthly, yearly: monthly * 12 };
}

const DAY_MIN = 24 * 60;

/** "20:40" a partir de minutos desde 00:00; passa da meia-noite sem quebrar. */
export function clockLabel(minutes: number): string {
  const inDay = ((Math.round(minutes) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/** "11h40" a partir de minutos. */
export function durationLabel(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
}

export type HeroExample = {
  capacityTons: number;
  noticeAtMin: number;
  windowStartMin: number;
  windowEndMin: number;
  arrivedAtMin: number;
  waitedMin: number;
};

/**
 * Registro da viagem de exemplo da primeira tela da home. Tudo o que é número derivado sai daqui:
 * fim da descarga, se chegou na janela, tempo além da franquia e a estadia pela regra R5 (`stayValue`).
 */
export function heroRecord(example: HeroExample = LANDING_EXAMPLE) {
  const unloadedAtMin = example.arrivedAtMin + example.waitedMin;
  return {
    ...example,
    unloadedAtMin,
    unloadedNextDay: unloadedAtMin >= DAY_MIN,
    insideWindow: example.arrivedAtMin >= example.windowStartMin && example.arrivedAtMin <= example.windowEndMin,
    excessMin: Math.max(0, example.waitedMin - BUSINESS.franchiseHours * 60),
    stay: stayValue(example.waitedMin, example.capacityTons),
  };
}

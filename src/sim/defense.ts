export type TraceLevel = 'GHOST' | 'ELEVATED' | 'CRITICAL' | 'BURNED';

export interface DefenseTickConfig {
  readonly sweepIntervalSec?: number;
  readonly sweepTracePenalty?: number;
  readonly sweepMessage?: string;
  readonly passiveDecayPer5s?: number;
  readonly dynamicFlagShiftSec?: number;
}

export interface DefenseEvent {
  readonly kind: 'threshold' | 'sweep' | 'burned';
  readonly level: TraceLevel;
  readonly message: string;
}

export class ActiveDefenseSystem {
  trace = 0;
  maxTraceSeen = 0;
  burned = false;
  private lastLevel: TraceLevel = 'GHOST';
  private sweepAccumSec = 0;
  private decayAccumSec = 0;
  private config: DefenseTickConfig = {};

  reset(config?: DefenseTickConfig): void {
    this.trace = 0;
    this.maxTraceSeen = 0;
    this.burned = false;
    this.lastLevel = 'GHOST';
    this.sweepAccumSec = 0;
    this.decayAccumSec = 0;
    this.config = config ?? {};
  }

  get level(): TraceLevel {
    if (this.trace >= 100) return 'BURNED';
    if (this.trace >= 75) return 'CRITICAL';
    if (this.trace >= 40) return 'ELEVATED';
    return 'GHOST';
  }

  addTrace(delta: number, reason?: string): DefenseEvent | null {
    if (this.burned) return null;
    this.trace = Math.max(0, Math.min(100, this.trace + delta));
    if (this.trace > this.maxTraceSeen) this.maxTraceSeen = this.trace;

    const nextLevel = this.level;
    if (nextLevel === 'BURNED') {
      this.burned = true;
      this.lastLevel = 'BURNED';
      return {
        kind: 'burned',
        level: 'BURNED',
        message: reason
          ? `CONNECTION TERMINATED BY SIREN_SOC (${reason})`
          : 'CONNECTION TERMINATED BY SIREN_SOC — TRACE REACHED 100%',
      };
    }

    if (nextLevel !== this.lastLevel) {
      const escalated =
        (this.lastLevel === 'GHOST' && (nextLevel === 'ELEVATED' || nextLevel === 'CRITICAL')) ||
        (this.lastLevel === 'ELEVATED' && nextLevel === 'CRITICAL');
      this.lastLevel = nextLevel;
      if (escalated) {
        return {
          kind: 'threshold',
          level: nextLevel,
          message:
            nextLevel === 'CRITICAL'
              ? '[SIREN_SOC // Elena Park]: Anomalous session confirmed. Dispatching active containment probes.'
              : '[SIREN_SOC // Elena Park]: Seeing weird egress jitter on internal subnet. Pulling netflow.',
        };
      }
    }

    return null;
  }

  tick(
    dtSec: number,
    sieveActive: boolean,
    hasDirtyLogs: boolean,
    cover?: (delta: number) => number,
  ): DefenseEvent | null {
    if (this.burned) return null;

    // Passive trace decay when SIEVE is active and holding clean
    if (sieveActive && this.trace > 0) {
      this.decayAccumSec += dtSec;
      if (this.decayAccumSec >= 5) {
        this.decayAccumSec -= 5;
        const decay = this.config.passiveDecayPer5s ?? 1;
        this.trace = Math.max(0, this.trace - decay);
        this.lastLevel = this.level;
      }
    }

    // Periodic Blue Team sweep when configured
    const interval = this.config.sweepIntervalSec ?? 0;
    if (interval > 0) {
      this.sweepAccumSec += dtSec;
      if (this.sweepAccumSec >= interval) {
        this.sweepAccumSec -= interval;
        if (hasDirtyLogs || !sieveActive) {
          const original = this.config.sweepTracePenalty ?? 10;
          const penalty = cover?.(original) ?? original;
          if (!penalty) return null;
          const ev = this.addTrace(penalty, 'Automated SIREN_SOC sweep');
          return (
            ev ?? {
              kind: 'sweep',
              level: this.level,
              message:
                (penalty === original ? this.config.sweepMessage : null) ??
                `[SIREN_SOC SWEEP] Uncloaked activity detected (+${penalty}% TRACE).`,
            }
          );
        }
      }
    }

    return null;
  }
}

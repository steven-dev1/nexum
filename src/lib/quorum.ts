/**
 * Quórum de una asamblea (probado en `tests/quorum.test.ts`). Un voto por unidad: el quórum se mide en unidades,
 * las presentes más las representadas con poder, sobre el total de unidades del conjunto. Hay quórum cuando se
 * supera (estrictamente) el porcentaje exigido: «más de la mitad» con el 50 % por defecto.
 */

export type QuorumCounts = {
  /** Unidades del conjunto. */
  total: number;
  /** Unidades presentes (asistencia registrada). */
  present: number;
  /** Unidades representadas con poder que no están ya presentes. */
  byProxy: number;
  /** Porcentaje que se debe superar. */
  requiredPct: number;
};

export type QuorumStatus = {
  represented: number;
  /** Porcentaje con un decimal. */
  pct: number;
  reached: boolean;
  /** Unidades mínimas para superar el porcentaje exigido. */
  needed: number;
  /** Unidades que faltan para tener quórum (0 si ya hay). */
  missing: number;
};

export function quorumStatus(c: QuorumCounts): QuorumStatus {
  const represented = c.present + c.byProxy;
  const pct = c.total > 0 ? Math.round((represented / c.total) * 1000) / 10 : 0;
  // Más de requiredPct %: represented * 100 > requiredPct * total.
  const needed = c.total > 0 ? Math.floor((c.requiredPct * c.total) / 100) + 1 : 0;
  const reached = c.total > 0 && represented * 100 > c.requiredPct * c.total;
  return { represented, pct, reached, needed, missing: reached ? 0 : Math.max(0, needed - represented) };
}

export const quorumLabel = (s: QuorumStatus) =>
  s.reached ? "Hay quórum" : s.missing === 1 ? "Falta 1 unidad para el quórum" : `Faltan ${s.missing} unidades para el quórum`;

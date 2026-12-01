/** Resultado de uma partida, contando a disputa de pênaltis quando o tempo normal empata. */
export type ResultadoPartida = {
  status: string;
  fase?: string;
  placarCasa: number;
  placarFora: number;
  penaltisCasa?: number | null;
  penaltisFora?: number | null;
};

export type Lado = "casa" | "fora";

/** Pênaltis só valem com empate no tempo normal: um gol lançado depois desfaz a disputa. */
export function temPenaltis(p: ResultadoPartida) {
  return p.penaltisCasa != null && p.penaltisFora != null && p.placarCasa === p.placarFora;
}

/** Quem ganhou a partida encerrada; null em jogo não encerrado ou empatado sem pênaltis. */
export function vencedor(p: ResultadoPartida): Lado | null {
  if (p.status !== "ENCERRADA") return null;
  if (p.placarCasa !== p.placarFora) return p.placarCasa > p.placarFora ? "casa" : "fora";
  if (temPenaltis(p) && p.penaltisCasa !== p.penaltisFora) return p.penaltisCasa! > p.penaltisFora! ? "casa" : "fora";
  return null;
}

/** Quem perdeu um jogo de mata-mata encerrado (fica em preto e branco e riscado). */
export function eliminado(p: ResultadoPartida): Lado | null {
  if (!p.fase || p.fase === "GRUPOS") return null;
  const v = vencedor(p);
  return v === "casa" ? "fora" : v === "fora" ? "casa" : null;
}

/** "4 x 3 pên." para mostrar junto do placar, ou null. */
export function textoPenaltis(p: ResultadoPartida) {
  return temPenaltis(p) ? `${p.penaltisCasa} x ${p.penaltisFora} pên.` : null;
}

/** Classes do time eliminado: escudo em preto e branco e nome riscado. */
export const classeEliminado = "grayscale opacity-60 line-through decoration-2";

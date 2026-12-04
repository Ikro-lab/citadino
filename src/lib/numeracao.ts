// Número da camisa no dia do jogo (sem imports de servidor: roda também no navegador).
//
// Antes do jogo o admin marca, na súmula, quem joga e o número que cada um
// vestiu (AtletaPartida). Time sem ninguém marcado = elenco todo, com o número
// do cadastro, como era antes.

type Relacionado = { atletaId: string; timeId: string; numero: number };
type AtletaBase = { id: string; numero: number };

/** atletaId → número do dia. */
export function mapaDeNumeros(relacionados: Relacionado[]) {
  return new Map(relacionados.map((r) => [r.atletaId, r.numero]));
}

/** O atleta com o número do dia (ou o do cadastro, se não foi relacionado). */
export function comNumeroDoDia<A extends AtletaBase>(atleta: A, numeros: Map<string, number>): A {
  const numero = numeros.get(atleta.id);
  return numero === undefined ? atleta : { ...atleta, numero };
}

/**
 * Atletas do time para lançar lances: só os relacionados (com o número do dia,
 * em ordem de camisa) ou, se o time não foi relacionado, o elenco todo.
 */
export function atletasDoJogo<A extends AtletaBase>(
  atletas: A[],
  timeId: string,
  relacionados: Relacionado[]
): A[] {
  const doTime = relacionados.filter((r) => r.timeId === timeId);
  if (doTime.length === 0) return atletas;
  const numeros = mapaDeNumeros(doTime);
  return atletas
    .filter((a) => numeros.has(a.id))
    .map((a) => comNumeroDoDia(a, numeros))
    .sort((a, b) => a.numero - b.numero);
}

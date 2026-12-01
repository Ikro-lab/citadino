import { getTenantPrisma } from "@/lib/tenant-prisma";
import { dayRange, formatDatetimeLocalBRT } from "@/lib/date-utils";
import { previsoesDeInicio } from "@/lib/atraso";

export { dayRange, todayStr, shiftDateStr } from "@/lib/date-utils";

export async function getFeed(tenantId: string, categoriaId: string, dateStr: string) {
  const { start, end } = dayRange(dateStr);
  const db = getTenantPrisma(tenantId);

  return db.partida.findMany({
    where: {
      categoriaId,
      dataHora: { gte: start, lte: end },
    },
    orderBy: { dataHora: "asc" },
    include: {
      timeCasa: { select: { id: true, nome: true, escudoUrl: true } },
      timeFora: { select: { id: true, nome: true, escudoUrl: true } },
      categoria: { select: { id: true, nome: true } },
    },
  });
}

export async function getFeedAgrupado(tenantId: string, dateStr: string) {
  const { start, end } = dayRange(dateStr);
  const db = getTenantPrisma(tenantId);

  const doDia = await db.partida.findMany({
    where: {
      dataHora: { gte: start, lte: end },
      categoria: { campeonato: { ativo: true } },
    },
    orderBy: [{ dataHora: "asc" }, { categoriaId: "asc" }],
    include: {
      timeCasa: { select: { id: true, nome: true, escudoUrl: true } },
      timeFora: { select: { id: true, nome: true, escudoUrl: true } },
      categoria: { select: { id: true, nome: true } },
    },
  });
  const previsoes = previsoesDeInicio(doDia);
  const partidas = doDia.map((p) => ({ ...p, previstoEm: previsoes.get(p.id) ?? null }));

  // Ordem do dia (horário): jogos seguidos da mesma categoria ficam sob um
  // título só; a categoria se repete se voltar a jogar mais tarde.
  const grupos: { chave: string; categoriaId: string; categoriaNome: string; partidas: typeof partidas }[] = [];
  for (const p of partidas) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.categoriaId === p.categoriaId) ultimo.partidas.push(p);
    else grupos.push({ chave: p.id, categoriaId: p.categoriaId, categoriaNome: p.categoria.nome, partidas: [p] });
  }

  return grupos;
}

/**
 * Dias (YYYY-MM-DD, horário de Brasília) entre `de` e `ate` que têm pelo menos
 * uma partida de campeonato ativo — destacados na faixa de datas do feed.
 */
export async function getDiasComJogo(tenantId: string, de: string, ate: string) {
  const db = getTenantPrisma(tenantId);
  const partidas = await db.partida.findMany({
    where: {
      dataHora: { gte: dayRange(de).start, lte: dayRange(ate).end },
      categoria: { campeonato: { ativo: true } },
    },
    select: { dataHora: true },
  });
  const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
  return Array.from(
    new Set(partidas.map((p) => new Date(p.dataHora.getTime() - BRT_OFFSET_MS).toISOString().slice(0, 10)))
  );
}

const RESULTADOS_FORMA = 5;

export async function getFormaRecente(tenantId: string, timeId: string) {
  const db = getTenantPrisma(tenantId);
  const partidas = await db.partida.findMany({
    where: {
      status: "ENCERRADA",
      OR: [{ timeCasaId: timeId }, { timeForaId: timeId }],
    },
    orderBy: { dataHora: "desc" },
    take: RESULTADOS_FORMA,
    select: { timeCasaId: true, placarCasa: true, placarFora: true },
  });

  return partidas
    .map((p): "V" | "E" | "D" => {
      const isCasa = p.timeCasaId === timeId;
      const golsPro = isCasa ? p.placarCasa : p.placarFora;
      const golsContra = isCasa ? p.placarFora : p.placarCasa;
      if (golsPro > golsContra) return "V";
      if (golsPro < golsContra) return "D";
      return "E";
    })
    .reverse();
}

export async function getFormaRecenteEmLote(tenantId: string, timeIds: string[]) {
  const unicos = Array.from(new Set(timeIds));
  const entradas = await Promise.all(
    unicos.map(async (id) => [id, await getFormaRecente(tenantId, id)] as const)
  );
  return Object.fromEntries(entradas) as Record<string, ("V" | "E" | "D")[]>;
}

/** Início previsto de um jogo agendado, pelo atraso dos anteriores do dia (null = no horário). */
async function getPrevistoEm(
  tenantId: string,
  partida: { id: string; dataHora: Date; status: string }
): Promise<Date | null> {
  if (partida.status !== "AGENDADA") return null;
  const { start, end } = dayRange(formatDatetimeLocalBRT(partida.dataHora).slice(0, 10));
  const doDia = await getTenantPrisma(tenantId).partida.findMany({
    where: {
      dataHora: { gte: start, lte: end },
      categoria: { campeonato: { ativo: true } },
    },
    select: { id: true, dataHora: true, iniciadaEm: true, status: true, local: true },
  });
  return previsoesDeInicio(doDia).get(partida.id) ?? null;
}

export async function getPartidaDetalhe(tenantId: string, id: string) {
  const partida = await buscarPartidaDetalhe(tenantId, id);
  if (!partida) return null;
  return { ...partida, previstoEm: await getPrevistoEm(tenantId, partida) };
}

async function buscarPartidaDetalhe(tenantId: string, id: string) {
  const db = getTenantPrisma(tenantId);
  return db.partida.findUnique({
    where: { id },
    include: {
      timeCasa: {
        select: {
          id: true,
          nome: true,
          escudoUrl: true,
          atletas: {
            select: { id: true, nome: true, apelido: true, numero: true, posicao: true, fotoUrl: true },
            orderBy: { numero: "asc" },
          },
        },
      },
      timeFora: {
        select: {
          id: true,
          nome: true,
          escudoUrl: true,
          atletas: {
            select: { id: true, nome: true, apelido: true, numero: true, posicao: true, fotoUrl: true },
            orderBy: { numero: "asc" },
          },
        },
      },
      categoria: { select: { id: true, nome: true } },
      cobrancasPenalti: {
        orderBy: { ordem: "asc" },
        select: {
          id: true,
          ordem: true,
          timeId: true,
          convertido: true,
          videoUrl: true,
          atleta: { select: { id: true, nome: true, apelido: true, numero: true } },
        },
      },
      eventos: {
        orderBy: { minuto: "asc" },
        include: {
          atleta: { select: { id: true, nome: true, apelido: true, numero: true } },
          atletaEntra: { select: { id: true, nome: true, apelido: true, numero: true } },
          time: { select: { id: true, nome: true } },
        },
      },
    },
  });
}

export type FeedPartida = Awaited<ReturnType<typeof getFeed>>[number];
export type FeedGrupo = Awaited<ReturnType<typeof getFeedAgrupado>>[number];
export type PartidaDetalhe = NonNullable<
  Awaited<ReturnType<typeof getPartidaDetalhe>>
>;

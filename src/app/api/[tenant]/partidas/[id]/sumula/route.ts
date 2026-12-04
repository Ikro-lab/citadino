import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { gerarSumulaPdf, type SumulaTime } from "@/lib/sumula-pdf";

/**
 * Súmula do jogo em PDF (download), só para o ADMIN: relação de atletas com o
 * número do dia, gols, cartões e espaço para as assinaturas.
 */
const SEM_CACHE = { "Cache-Control": "private, no-store" };
const TZ = "America/Sao_Paulo";

const FASES: Record<string, string> = {
  GRUPOS: "Fase de grupos",
  OITAVAS: "Oitavas de final",
  QUARTAS: "Quartas de final",
  SEMIFINAL: "Semifinal",
  TERCEIRO_LUGAR: "Disputa de 3º lugar",
  FINAL: "Final",
};

function slug(texto: string) {
  return (
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "time"
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ tenant: string; id: string }> }) {
  const { tenant: tenantSlug, id } = await params;

  const session = await auth();
  const user = session?.user;
  if (!user || !user.tenantId || user.tenantSlug !== tenantSlug) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: SEM_CACHE });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403, headers: SEM_CACHE });
  }

  const db = getTenantPrisma(user.tenantId);
  const elenco = { orderBy: { numero: "asc" as const }, select: { id: true, nome: true, apelido: true, numero: true } };
  const partida = await db.partida.findUnique({
    where: { id },
    include: {
      tenant: { select: { nome: true } },
      categoria: { select: { nome: true, campeonato: { select: { nome: true, temporada: true } } } },
      timeCasa: { select: { id: true, nome: true, atletas: elenco } },
      timeFora: { select: { id: true, nome: true, atletas: elenco } },
      relacionados: { select: { atletaId: true, timeId: true, numero: true } },
      eventos: {
        orderBy: [{ minuto: "asc" }, { createdAt: "asc" }],
        select: { tipo: true, minuto: true, timeId: true, atletaId: true, atletaEntraId: true },
      },
    },
  });
  if (!partida) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: SEM_CACHE });
  }

  // Time relacionado: só quem foi marcado (com o número do dia) e quem tem lance
  // no jogo mesmo sem ter sido marcado. Sem relação: o elenco todo do cadastro.
  const montarTime = (time: typeof partida.timeCasa): SumulaTime => {
    const doTime = partida.relacionados.filter((r) => r.timeId === time.id);
    const nome = (a: { nome: string; apelido: string | null }) => (a.apelido ? `${a.nome} (${a.apelido})` : a.nome);
    if (doTime.length === 0) {
      return { id: time.id, nome: time.nome, numerosDoDia: false, atletas: time.atletas.map((a) => ({ ...a, nome: nome(a) })) };
    }
    const numeros = new Map(doTime.map((r) => [r.atletaId, r.numero]));
    const comLance = new Set(partida.eventos.flatMap((e) => [e.atletaId, e.atletaEntraId]).filter(Boolean) as string[]);
    const atletas = time.atletas
      .filter((a) => numeros.has(a.id) || comLance.has(a.id))
      .map((a) => ({ id: a.id, nome: nome(a), numero: numeros.get(a.id) ?? a.numero }))
      .sort((a, b) => a.numero - b.numero);
    return { id: time.id, nome: time.nome, numerosDoDia: true, atletas };
  };

  const agora = new Date();
  const pdf = await gerarSumulaPdf({
    organizacao: partida.tenant.nome,
    campeonato: partida.categoria.campeonato.nome.includes(partida.categoria.campeonato.temporada)
      ? partida.categoria.campeonato.nome
      : `${partida.categoria.campeonato.nome} ${partida.categoria.campeonato.temporada}`.trim(),
    categoria: partida.categoria.nome,
    fase: FASES[partida.fase] ?? partida.fase,
    rodada: partida.rodada,
    data: partida.dataHora.toLocaleDateString("pt-BR", { timeZone: TZ }),
    hora: partida.dataHora.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }),
    local: partida.local,
    status: partida.status,
    casa: montarTime(partida.timeCasa),
    fora: montarTime(partida.timeFora),
    placarCasa: partida.placarCasa,
    placarFora: partida.placarFora,
    penaltisCasa: partida.penaltisCasa,
    penaltisFora: partida.penaltisFora,
    eventos: partida.eventos,
    geradaEm: agora.toLocaleString("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }),
  });

  const dia = partida.dataHora.toLocaleDateString("en-CA", { timeZone: TZ });
  const arquivo = `sumula-${slug(partida.timeCasa.nome)}-x-${slug(partida.timeFora.nome)}-${dia}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      ...SEM_CACHE,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${arquivo}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

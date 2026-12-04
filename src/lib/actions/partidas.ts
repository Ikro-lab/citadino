"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { requireAdmin } from "@/lib/require-role";
import { auth } from "@/auth";
import { paths } from "@/lib/tenant-path";
import { notifyPartidaEvento } from "@/lib/push/notify";
import { parseDatetimeLocalAsBRT } from "@/lib/date-utils";
import { extrairYoutubeId, segundoDoLink, youtubeUrlNoSegundo } from "@/lib/youtube";
import { buscarInicioLiveYoutube } from "@/lib/youtube-live";
import { casarGolLancado } from "@/lib/gols-sugeridos";
import { VAGAS, escalacaoAtual, minutoDeJogo, type Titulares } from "@/lib/escalacao";
import type { FasePartida, TipoEvento } from "@prisma/client";

// Quem lança o gol na súmula normalmente registra alguns segundos depois do
// lance. O link do clipe volta esse tempo; o player ainda mostra 10s antes.
const ATRASO_REGISTRO_SEGUNDOS = 12;

type TenantDb = ReturnType<typeof getTenantPrisma>;

/**
 * Garante que a partida sabe quando a live começou, perguntando ao YouTube
 * se ainda não souber. Retorna o início (ou null se não deu para descobrir).
 */
async function garantirInicioLive(
  db: TenantDb,
  partida: { id: string; linkTransmissaoUrl: string | null; transmissaoInicioEm: Date | null }
): Promise<Date | null> {
  if (partida.transmissaoInicioEm) return partida.transmissaoInicioEm;
  const videoId = extrairYoutubeId(partida.linkTransmissaoUrl);
  if (!videoId) return null;

  const inicio = await buscarInicioLiveYoutube(videoId);
  if (inicio) {
    await db.partida.update({ where: { id: partida.id }, data: { transmissaoInicioEm: inicio } });
  }
  return inicio;
}

const SO_ORGANIZACAO = "Só a organização do campeonato pode lançar ou editar lances.";

/** Lances (súmula, vídeos, substituições) são só do admin do campeonato. */
async function exigirAdmin() {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  if (session.user.role !== "ADMIN") throw new Error(SO_ORGANIZACAO);
  return session;
}

export async function assertPodeEditarEvento(eventoId: string) {
  const session = await exigirAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const evento = await db.eventoPartida.findUnique({
    where: { id: eventoId },
    select: { partidaId: true, timeId: true },
  });
  if (!evento) throw new Error("Evento não encontrado.");
  return evento;
}

function parseForm(formData: FormData) {
  return {
    categoriaId: String(formData.get("categoriaId") || ""),
    timeCasaId: String(formData.get("timeCasaId") || ""),
    timeForaId: String(formData.get("timeForaId") || ""),
    dataHora: String(formData.get("dataHora") || ""),
    local: String(formData.get("local") || "").trim() || null,
    rodada: formData.get("rodada") ? Number(formData.get("rodada")) : null,
    fase: (String(formData.get("fase") || "GRUPOS")) as FasePartida,
  };
}

export async function createPartida(formData: FormData) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const data = parseForm(formData);
  if (
    !data.categoriaId ||
    !data.timeCasaId ||
    !data.timeForaId ||
    !data.dataHora ||
    data.timeCasaId === data.timeForaId
  ) {
    return;
  }

  await db.partida.create({
    data: {
      tenantId: session.user.tenantId!,
      categoriaId: data.categoriaId,
      timeCasaId: data.timeCasaId,
      timeForaId: data.timeForaId,
      dataHora: parseDatetimeLocalAsBRT(data.dataHora),
      local: data.local,
      rodada: data.rodada,
      fase: data.fase,
    },
  });
  revalidatePath(paths.admin.partidas(tenantSlug));
  revalidatePath(paths.home(tenantSlug));
}

export async function updatePartida(id: string, formData: FormData) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const data = parseForm(formData);
  if (!data.categoriaId || !data.timeCasaId || !data.timeForaId || !data.dataHora) return;

  await db.partida.update({
    where: { id },
    data: {
      categoriaId: data.categoriaId,
      timeCasaId: data.timeCasaId,
      timeForaId: data.timeForaId,
      dataHora: parseDatetimeLocalAsBRT(data.dataHora),
      local: data.local,
      rodada: data.rodada,
      fase: data.fase,
    },
  });
  revalidatePath(paths.admin.partidas(tenantSlug));
  revalidatePath(paths.partida(tenantSlug, id));
  redirect(paths.admin.partidas(tenantSlug));
}

export async function deletePartida(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  await db.partida.delete({ where: { id } });
  revalidatePath(paths.admin.partidas(session.user.tenantSlug!));
}

export async function iniciarPartida(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const partida = await db.partida.update({
    where: { id },
    data: { status: "AO_VIVO", iniciadaEm: new Date(), intervaloEm: null, segundoTempoEm: null },
    include: { timeCasa: true, timeFora: true },
  });
  await garantirInicioLive(db, partida);
  revalidatePath(paths.admin.partidaSumula(tenantSlug, id));
  revalidatePath(paths.home(tenantSlug));
  await notifyPartidaEvento(session.user.tenantId!, partida.id, {
    title: `Começou! ${partida.timeCasa.nome} x ${partida.timeFora.nome}`,
    body: "A partida está ao vivo.",
  });
}

/** Fim do 1º tempo: o minuto de jogo para até o toque em "Iniciar 2º tempo". */
export async function encerrarPrimeiroTempo(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const { count } = await db.partida.updateMany({
    where: { id, status: "AO_VIVO", intervaloEm: null },
    data: { intervaloEm: new Date() },
  });
  if (count === 0) return;
  const partida = await db.partida.findUniqueOrThrow({ where: { id }, include: { timeCasa: true, timeFora: true } });
  revalidatePath(paths.admin.partidaSumula(tenantSlug, id));
  revalidatePath(paths.partida(tenantSlug, id));
  revalidatePath(paths.home(tenantSlug));
  await notifyPartidaEvento(session.user.tenantId!, id, {
    title: `Intervalo: ${partida.timeCasa.nome} ${partida.placarCasa} x ${partida.placarFora} ${partida.timeFora.nome}`,
    body: "Fim do 1º tempo.",
  });
}

export async function iniciarSegundoTempo(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const { count } = await db.partida.updateMany({
    where: { id, status: "AO_VIVO", intervaloEm: { not: null }, segundoTempoEm: null },
    data: { segundoTempoEm: new Date() },
  });
  if (count === 0) return;
  const partida = await db.partida.findUniqueOrThrow({ where: { id }, include: { timeCasa: true, timeFora: true } });
  revalidatePath(paths.admin.partidaSumula(tenantSlug, id));
  revalidatePath(paths.partida(tenantSlug, id));
  revalidatePath(paths.home(tenantSlug));
  await notifyPartidaEvento(session.user.tenantId!, id, {
    title: `Começou o 2º tempo: ${partida.timeCasa.nome} x ${partida.timeFora.nome}`,
    body: `${partida.timeCasa.nome} ${partida.placarCasa} x ${partida.placarFora} ${partida.timeFora.nome}`,
  });
}

export async function encerrarPartida(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const partida = await db.partida.update({
    where: { id },
    data: { status: "ENCERRADA" },
    include: { timeCasa: true, timeFora: true },
  });
  revalidatePath(paths.admin.partidaSumula(tenantSlug, id));
  revalidatePath(paths.home(tenantSlug));
  revalidatePath(paths.classificacao(tenantSlug));
  await notifyPartidaEvento(session.user.tenantId!, partida.id, {
    title: `Fim de jogo: ${partida.timeCasa.nome} ${partida.placarCasa} x ${partida.placarFora} ${partida.timeFora.nome}`,
    body: "Confira os detalhes da partida.",
  });
}

/**
 * Resultado da disputa de pênaltis (jogo empatado no tempo normal). Os dois
 * campos vazios apagam a disputa lançada por engano.
 */
export async function setPenaltis(id: string, formData: FormData) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const ler = (campo: string) => {
    const texto = String(formData.get(campo) ?? "").trim();
    if (texto === "") return null;
    const n = Number(texto);
    if (!Number.isInteger(n) || n < 0 || n > 99) throw new Error("Pênaltis precisam ser um número de 0 a 99.");
    return n;
  };
  const penaltisCasa = ler("penaltisCasa");
  const penaltisFora = ler("penaltisFora");
  if ((penaltisCasa === null) !== (penaltisFora === null)) throw new Error("Preencha os pênaltis dos dois times.");
  if (penaltisCasa !== null && penaltisCasa === penaltisFora) throw new Error("A disputa de pênaltis não termina empatada.");

  const partida = await db.partida.findUniqueOrThrow({ where: { id } });
  if (penaltisCasa !== null && partida.placarCasa !== partida.placarFora) {
    throw new Error("Pênaltis só depois de empate no tempo normal.");
  }
  await db.partida.update({ where: { id }, data: { penaltisCasa, penaltisFora } });
  revalidatePath(paths.admin.partidaSumula(tenantSlug, id));
  revalidatePath(paths.partida(tenantSlug, id));
  revalidatePath(paths.home(tenantSlug));
  revalidatePath(paths.classificacao(tenantSlug));
}

/** Com cobranças cadastradas, o placar da disputa é a soma delas. */
async function sincronizarPenaltis(db: TenantDb, partidaId: string) {
  const partida = await db.partida.findUniqueOrThrow({
    where: { id: partidaId },
    select: { timeCasaId: true, cobrancasPenalti: { select: { timeId: true, convertido: true } } },
  });
  const cobrancas = partida.cobrancasPenalti;
  const gols = (timeId: string) => cobrancas.filter((c) => c.convertido && c.timeId === timeId).length;
  await db.partida.update({
    where: { id: partidaId },
    data:
      cobrancas.length === 0
        ? { penaltisCasa: null, penaltisFora: null }
        : {
            penaltisCasa: gols(partida.timeCasaId),
            penaltisFora: cobrancas.filter((c) => c.convertido).length - gols(partida.timeCasaId),
          },
  });
}

function revalidarPenaltis(tenantSlug: string, partidaId: string) {
  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
  revalidatePath(paths.penaltis(tenantSlug, partidaId));
  revalidatePath(paths.home(tenantSlug));
  revalidatePath(paths.classificacao(tenantSlug));
}

/** Uma cobrança da disputa de pênaltis, sempre no fim da fila (ordem seguinte). */
export async function addCobrancaPenalti(partidaId: string, formData: FormData) {
  const session = await requireAdmin();
  const tenantId = session.user.tenantId!;
  const db = getTenantPrisma(tenantId);
  const partida = await db.partida.findUniqueOrThrow({ where: { id: partidaId } });
  if (partida.placarCasa !== partida.placarFora) throw new Error("Pênaltis só depois de empate no tempo normal.");

  const timeId = String(formData.get("timeId") ?? "");
  if (timeId !== partida.timeCasaId && timeId !== partida.timeForaId) throw new Error("Escolha o time que bateu.");
  const atletaId = String(formData.get("atletaId") ?? "") || null;
  if (atletaId) {
    const atleta = await db.atleta.findUnique({ where: { id: atletaId }, select: { timeId: true } });
    if (atleta?.timeId !== timeId) throw new Error("O batedor não é desse time.");
  }
  const videoUrl = String(formData.get("videoUrl") ?? "").trim() || null;
  if (videoUrl && !/^https?:\/\//.test(videoUrl)) throw new Error("O vídeo precisa ser um link (https://...).");

  const ultima = await db.cobrancaPenalti.findFirst({ where: { partidaId }, orderBy: { ordem: "desc" } });
  await db.cobrancaPenalti.create({
    data: {
      tenantId,
      partidaId,
      timeId,
      atletaId,
      ordem: (ultima?.ordem ?? 0) + 1,
      convertido: formData.get("convertido") === "sim",
      videoUrl,
    },
  });
  await sincronizarPenaltis(db, partidaId);
  revalidarPenaltis(session.user.tenantSlug!, partidaId);
}

export async function deleteCobrancaPenalti(cobrancaId: string, partidaId: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const apagada = await db.cobrancaPenalti.delete({ where: { id: cobrancaId } });
  // As seguintes sobem uma posição: a fila continua 1ª, 2ª, 3ª...
  await db.cobrancaPenalti.updateMany({
    where: { partidaId, ordem: { gt: apagada.ordem } },
    data: { ordem: { decrement: 1 } },
  });
  await sincronizarPenaltis(db, partidaId);
  revalidarPenaltis(session.user.tenantSlug!, partidaId);
}

export async function adiarPartida(id: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  await db.partida.update({ where: { id }, data: { status: "ADIADA" } });
  revalidatePath(paths.admin.partidas(tenantSlug));
  revalidatePath(paths.home(tenantSlug));
}

export async function addEvento(partidaId: string, formData: FormData) {
  const tipo = String(formData.get("tipo") || "") as TipoEvento;
  const timeId = String(formData.get("timeId") || "");
  const atletaId = String(formData.get("atletaId") || "") || null;
  const minuto = Number(formData.get("minuto"));
  const descricao = String(formData.get("descricao") || "").trim() || null;

  if (!tipo || !timeId || Number.isNaN(minuto)) return;

  await exigirAdmin();

  const session = await auth();
  const tenantId = session!.user.tenantId!;
  const tenantSlug = session!.user.tenantSlug!;
  const db = getTenantPrisma(tenantId);

  let eventoId = "";
  const partida = await db.$transaction(async (tx) => {
    const evento = await tx.eventoPartida.create({
      data: { tenantId, partidaId, tipo, timeId, atletaId, minuto, descricao, lancadoPorId: session!.user.id },
    });
    eventoId = evento.id;

    if (tipo === "GOL") {
      const current = await tx.partida.findUniqueOrThrow({ where: { id: partidaId } });
      const isCasa = timeId === current.timeCasaId;
      return tx.partida.update({
        where: { id: partidaId },
        data: isCasa
          ? { placarCasa: { increment: 1 } }
          : { placarFora: { increment: 1 } },
        include: { timeCasa: true, timeFora: true },
      });
    }

    return tx.partida.findUniqueOrThrow({
      where: { id: partidaId },
      include: { timeCasa: true, timeFora: true },
    });
  });

  // Gol com live no YouTube: o lance ganha o link do vídeo já no minuto certo.
  const videoId = extrairYoutubeId(partida.linkTransmissaoUrl);
  if (tipo === "GOL" && videoId) {
    const registradoEm = Date.now();
    const inicio = await garantirInicioLive(db, partida);
    if (inicio) {
      const segundo = Math.floor((registradoEm - inicio.getTime()) / 1000) - ATRASO_REGISTRO_SEGUNDOS;
      if (segundo > 0) {
        await db.eventoPartida.update({
          where: { id: eventoId },
          data: { videoUrl: youtubeUrlNoSegundo(videoId, segundo) },
        });
      }
    }
  }
  // Gol que a live já mostrou: o clipe dela fica para aprovar e, se a transmissão
  // já tinha lançado esse gol, ele não conta duas vezes nem avisa o público de novo.
  const repetido = tipo === "GOL" && (await casarGolLancado(tenantId, eventoId));

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.treinador.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
  revalidatePath(paths.home(tenantSlug));

  if (tipo === "GOL" && !repetido) {
    const timeNome = timeId === partida.timeCasaId ? partida.timeCasa.nome : partida.timeFora.nome;
    await notifyPartidaEvento(tenantId, partidaId, {
      title: `Gol de ${timeNome}!`,
      body: `${partida.timeCasa.nome} ${partida.placarCasa} x ${partida.placarFora} ${partida.timeFora.nome}`,
    });
  } else if (tipo === "CARTAO_VERMELHO") {
    await notifyPartidaEvento(tenantId, partidaId, {
      title: "Cartão vermelho!",
      body: `${partida.timeCasa.nome} x ${partida.timeFora.nome}`,
    });
  }
}

/**
 * Troca um jogador em quadra por um do banco, pela quadra da página da partida.
 * Antes do jogo, só muda os titulares; com o jogo rolando, vira uma
 * substituição na súmula (aparece em Detalhes e na Linha do tempo).
 * O treinador escolhe os titulares do próprio time, só antes do jogo; com a
 * partida rolando, as substituições são da organização.
 */
export async function substituirAtleta(partidaId: string, timeId: string, saiId: string, entraId: string) {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const tenantId = session.user.tenantId!;
  const tenantSlug = session.user.tenantSlug!;
  const db = getTenantPrisma(tenantId);

  const elenco = { select: { id: true, posicao: true }, orderBy: { numero: "asc" as const } };
  const partida = await db.partida.findUnique({
    where: { id: partidaId },
    include: {
      timeCasa: { select: { treinadorId: true, atletas: elenco } },
      timeFora: { select: { treinadorId: true, atletas: elenco } },
      eventos: {
        where: { tipo: "SUBSTITUICAO", timeId },
        select: { tipo: true, atletaId: true, atletaEntraId: true, createdAt: true },
      },
    },
  });
  if (!partida) throw new Error("Partida não encontrada.");
  if (timeId !== partida.timeCasaId && timeId !== partida.timeForaId) throw new Error("Time fora desta partida.");

  const ehCasa = timeId === partida.timeCasaId;
  const time = ehCasa ? partida.timeCasa : partida.timeFora;
  if (partida.status !== "AO_VIVO" && partida.status !== "AGENDADA") {
    throw new Error("A escalação só muda antes ou durante o jogo.");
  }
  if (session.user.role !== "ADMIN") {
    if (session.user.role !== "TREINADOR" || time.treinadorId !== session.user.id) {
      throw new Error("Só a organização ou o treinador do time pode mudar a escalação.");
    }
    if (partida.status !== "AGENDADA") {
      throw new Error("Com o jogo rolando, as substituições são lançadas pela organização.");
    }
  }

  const titularesJson = ehCasa ? partida.escalacaoCasa : partida.escalacaoFora;
  const { quadra } = escalacaoAtual(time.atletas, titularesJson, partida.eventos);
  const vaga = VAGAS.find((v) => quadra[v]?.id === saiId);
  if (!vaga) throw new Error("Esse atleta não está em quadra.");
  if (!time.atletas.some((a) => a.id === entraId) || VAGAS.some((v) => quadra[v]?.id === entraId)) {
    throw new Error("Escolha um atleta do banco.");
  }

  if (partida.status === "AO_VIVO") {
    await db.eventoPartida.create({
      data: {
        tenantId,
        partidaId,
        tipo: "SUBSTITUICAO",
        timeId,
        atletaId: saiId,
        atletaEntraId: entraId,
        minuto: minutoDeJogo(partida),
        lancadoPorId: session.user.id,
      },
    });
  } else {
    const titulares: Titulares = {};
    for (const v of VAGAS) titulares[v] = quadra[v]?.id;
    titulares[vaga] = entraId;
    await db.partida.update({
      where: { id: partidaId },
      data: ehCasa ? { escalacaoCasa: JSON.stringify(titulares) } : { escalacaoFora: JSON.stringify(titulares) },
    });
  }

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.treinador.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
}

export async function deleteEvento(eventoId: string, partidaId: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;

  await db.$transaction(async (tx) => {
    const evento = await tx.eventoPartida.delete({ where: { id: eventoId } });

    if (evento.tipo === "GOL") {
      // Gol apagado: o clipe dele na aba Gols detectados não tem mais o que aprovar.
      await tx.golSugerido.updateMany({
        where: { eventoId },
        data: { status: "DESCARTADO", eventoId: null, resolvidoEm: new Date() },
      });
      const current = await tx.partida.findUniqueOrThrow({ where: { id: partidaId } });
      const isCasa = evento.timeId === current.timeCasaId;
      await tx.partida.update({
        where: { id: partidaId },
        data: isCasa
          ? { placarCasa: { decrement: 1 } }
          : { placarFora: { decrement: 1 } },
      });
    }
  });

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
  revalidatePath(paths.home(tenantSlug));
}

/**
 * Troca o jogador de um lance já lançado (o autor do gol muitas vezes só se
 * confirma na súmula física). Aceita "sem jogador"; o time e o placar não mudam.
 */
export async function setEventoAtleta(eventoId: string, partidaId: string, formData: FormData) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const atletaId = String(formData.get("atletaId") || "") || null;

  const evento = await db.eventoPartida.findUniqueOrThrow({ where: { id: eventoId } });
  if (evento.partidaId !== partidaId || evento.tipo === "SUBSTITUICAO") return;
  if (atletaId) {
    const atleta = await db.atleta.findUnique({ where: { id: atletaId }, select: { timeId: true } });
    if (atleta?.timeId !== evento.timeId) throw new Error("Escolha um atleta do time do lance.");
  }

  await db.eventoPartida.update({ where: { id: eventoId }, data: { atletaId } });

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
  revalidatePath(paths.artilharia(tenantSlug));
  revalidatePath(paths.home(tenantSlug));
}

/**
 * Súmula de antes do jogo: quem joga por cada time e o número que vestiu no
 * dia. Campos: `joga` (um por atleta marcado, valor = atletaId) e
 * `numero_<atletaId>`. Substitui a relação anterior da partida inteira.
 */
export async function salvarNumeracao(
  partidaId: string,
  _anterior: { erro?: string; ok?: boolean },
  formData: FormData
): Promise<{ erro?: string; ok?: boolean }> {
  const session = await requireAdmin();
  const tenantId = session.user.tenantId!;
  const tenantSlug = session.user.tenantSlug!;
  const db = getTenantPrisma(tenantId);

  const partida = await db.partida.findUnique({
    where: { id: partidaId },
    include: {
      timeCasa: { select: { id: true, nome: true, atletas: { select: { id: true, nome: true } } } },
      timeFora: { select: { id: true, nome: true, atletas: { select: { id: true, nome: true } } } },
    },
  });
  if (!partida) return { erro: "Partida não encontrada." };

  const marcados = new Set(formData.getAll("joga").map(String));
  const linhas: { atletaId: string; timeId: string; numero: number }[] = [];
  for (const time of [partida.timeCasa, partida.timeFora]) {
    const usados = new Map<number, string>();
    for (const atleta of time.atletas) {
      if (!marcados.has(atleta.id)) continue;
      const bruto = String(formData.get(`numero_${atleta.id}`) ?? "").trim();
      const numero = Number(bruto);
      if (!bruto || !Number.isInteger(numero) || numero < 0 || numero > 999) {
        return { erro: `Informe o número de ${atleta.nome} (${time.nome}).` };
      }
      const outro = usados.get(numero);
      if (outro) return { erro: `${time.nome}: o número ${numero} está com ${outro} e ${atleta.nome}.` };
      usados.set(numero, atleta.nome);
      linhas.push({ atletaId: atleta.id, timeId: time.id, numero });
    }
  }

  await db.$transaction([
    db.atletaPartida.deleteMany({ where: { partidaId } }),
    db.atletaPartida.createMany({ data: linhas.map((l) => ({ ...l, tenantId, partidaId })) }),
  ]);

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.admin.partidaNumeracao(tenantSlug, partidaId));
  return { ok: true };
}

export async function setEventoVideo(eventoId: string, videoUrl: string) {
  const evento = await assertPodeEditarEvento(eventoId);
  if (!videoUrl) return;

  const session = await auth();
  const tenantSlug = session!.user.tenantSlug!;
  const db = getTenantPrisma(session!.user.tenantId!);

  await db.eventoPartida.update({
    where: { id: eventoId },
    data: { videoUrl },
  });

  revalidatePath(paths.admin.partidaSumula(tenantSlug, evento.partidaId));
  revalidatePath(paths.treinador.partidaSumula(tenantSlug, evento.partidaId));
  revalidatePath(paths.partida(tenantSlug, evento.partidaId));
}

export async function setLinkTransmissao(partidaId: string, formData: FormData) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;
  const url = String(formData.get("linkTransmissaoUrl") || "").trim() || null;

  const atual = await db.partida.findUniqueOrThrow({ where: { id: partidaId } });
  const mudouLink = atual.linkTransmissaoUrl !== url;

  const partida = await db.partida.update({
    where: { id: partidaId },
    // Link novo = outra live: o início antigo não vale mais.
    data: { linkTransmissaoUrl: url, ...(mudouLink ? { transmissaoInicioEm: null } : {}) },
  });
  await garantirInicioLive(db, partida);

  revalidatePath(paths.admin.partidaSumula(tenantSlug, partidaId));
  revalidatePath(paths.partida(tenantSlug, partidaId));
}

/**
 * Plano B quando o YouTube não informa o início: o organizador toca no botão
 * no momento em que a live entra no ar.
 */
export async function marcarInicioLiveAgora(partidaId: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  await db.partida.update({ where: { id: partidaId }, data: { transmissaoInicioEm: new Date() } });
  revalidatePath(paths.admin.partidaSumula(session.user.tenantSlug!, partidaId));
}

/** Tenta de novo ler o início da live no YouTube (ex: a live entrou no ar depois de salvar o link). */
export async function sincronizarInicioLive(partidaId: string) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const partida = await db.partida.findUniqueOrThrow({ where: { id: partidaId } });
  await garantirInicioLive(db, { ...partida, transmissaoInicioEm: null });
  revalidatePath(paths.admin.partidaSumula(session.user.tenantSlug!, partidaId));
}

/** Ajuste fino do clipe automático: adianta ou atrasa o ponto do vídeo em alguns segundos. */
export async function ajustarClipeEvento(eventoId: string, deltaSegundos: number) {
  const session = await requireAdmin();
  const db = getTenantPrisma(session.user.tenantId!);
  const tenantSlug = session.user.tenantSlug!;

  const evento = await db.eventoPartida.findUniqueOrThrow({ where: { id: eventoId } });
  const videoId = extrairYoutubeId(evento.videoUrl);
  const segundo = evento.videoUrl ? segundoDoLink(evento.videoUrl) : null;
  if (!videoId || segundo === null) return;

  await db.eventoPartida.update({
    where: { id: eventoId },
    data: { videoUrl: youtubeUrlNoSegundo(videoId, segundo + deltaSegundos) },
  });

  revalidatePath(paths.admin.partidaSumula(tenantSlug, evento.partidaId));
  revalidatePath(paths.partida(tenantSlug, evento.partidaId));
}

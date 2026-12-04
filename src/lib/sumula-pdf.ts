import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

// Súmula de jogo de futsal em PDF (A4), montada com os lances lançados no
// sistema e os números do dia (súmula de antes do jogo).

export type SumulaAtleta = { id: string; nome: string; numero: number };
export type SumulaTime = { id: string; nome: string; atletas: SumulaAtleta[]; numerosDoDia: boolean };
export type SumulaEvento = {
  tipo: string;
  minuto: number;
  timeId: string;
  atletaId: string | null;
  atletaEntraId: string | null;
};
export type SumulaDados = {
  organizacao: string;
  campeonato: string;
  categoria: string;
  fase: string;
  rodada: number | null;
  data: string;
  hora: string;
  local: string | null;
  status: string;
  casa: SumulaTime;
  fora: SumulaTime;
  placarCasa: number;
  placarFora: number;
  /** Disputa de pênaltis (mata-mata empatado), quando houve. */
  penaltisCasa?: number | null;
  penaltisFora?: number | null;
  eventos: SumulaEvento[];
  geradaEm: string;
};

const A4 = { w: 595.28, h: 841.89 };
const M = 36;
const LARGURA = A4.w - 2 * M;
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.42, 0.42, 0.42);
const FUNDO = rgb(0.9, 0.9, 0.9);

/** As fontes padrão do PDF só têm Latin-1 (WinAnsi): emoji e afins saem. */
function limpar(texto: string) {
  return texto
    .normalize("NFC")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function gerarSumulaPdf(d: SumulaDados): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(limpar(`Súmula ${d.casa.nome} x ${d.fora.nome}`));
  pdf.setCreator("Citadino");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = pdf.addPage([A4.w, A4.h]);
  let y = A4.h - M;

  const largura = (t: string, f: PDFFont, s: number) => f.widthOfTextAtSize(t, s);
  /** Corta com "..." para caber em `max` pontos. */
  const caber = (texto: string, f: PDFFont, s: number, max: number) => {
    let t = limpar(texto);
    if (largura(t, f, s) <= max) return t;
    while (t.length > 1 && largura(t + "...", f, s) > max) t = t.slice(0, -1);
    return t.trimEnd() + "...";
  };
  const escrever = (
    texto: string,
    x: number,
    yy: number,
    { f = normal, s = 9, cor = PRETO, max, alinhar = "esq" }: { f?: PDFFont; s?: number; cor?: typeof PRETO; max?: number; alinhar?: "esq" | "centro" | "dir" } = {}
  ) => {
    const t = max ? caber(texto, f, s, max) : limpar(texto);
    const w = largura(t, f, s);
    const xx = alinhar === "centro" ? x - w / 2 : alinhar === "dir" ? x - w : x;
    page.drawText(t, { x: xx, y: yy, size: s, font: f, color: cor });
  };
  const caixa = (x: number, yy: number, w: number, h: number, fundo?: typeof FUNDO) =>
    page.drawRectangle({ x, y: yy, width: w, height: h, borderColor: PRETO, borderWidth: 0.6, color: fundo });
  const linha = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.6, color: PRETO });
  /** Garante `h` pontos livres; senão, nova página. */
  const espaco = (h: number) => {
    if (y - h >= M + 14) return;
    page = pdf.addPage([A4.w, A4.h]);
    y = A4.h - M;
  };
  const titulo = (texto: string) => {
    espaco(22);
    caixa(M, y - 16, LARGURA, 16, FUNDO);
    escrever(texto, M + 6, y - 11.5, { f: negrito, s: 9 });
    y -= 16;
  };

  // Cabeçalho.
  escrever(d.organizacao, A4.w / 2, y - 12, { f: negrito, s: 13, alinhar: "centro", max: LARGURA });
  y -= 18;
  escrever(d.campeonato, A4.w / 2, y - 10, { s: 10, alinhar: "centro", max: LARGURA });
  y -= 16;
  escrever("SÚMULA DE JOGO - FUTSAL", A4.w / 2, y - 12, { f: negrito, s: 12, alinhar: "centro" });
  y -= 24;

  // Dados do jogo.
  const campos: [string, string][] = [
    ["Categoria", d.categoria],
    ["Fase", d.rodada ? `${d.fase} - ${d.rodada}ª rodada` : d.fase],
    ["Data", d.data],
    ["Horário", d.hora],
  ];
  const wCampo = LARGURA / campos.length;
  campos.forEach(([rotulo, valor], i) => {
    const x = M + i * wCampo;
    caixa(x, y - 28, wCampo, 28);
    escrever(rotulo.toUpperCase(), x + 5, y - 9, { s: 6.5, cor: CINZA });
    escrever(valor, x + 5, y - 22, { f: negrito, s: 9, max: wCampo - 10 });
  });
  y -= 28;
  caixa(M, y - 28, LARGURA, 28);
  escrever("LOCAL", M + 5, y - 9, { s: 6.5, cor: CINZA });
  escrever(d.local || "", M + 5, y - 22, { f: negrito, s: 9, max: LARGURA - 10 });
  y -= 38;

  // Resultado.
  const temPenaltis = d.penaltisCasa != null && d.penaltisFora != null;
  const altResultado = temPenaltis ? 56 : 44;
  caixa(M, y - altResultado, LARGURA, altResultado);
  escrever(d.status === "ENCERRADA" ? "RESULTADO FINAL" : "PLACAR", A4.w / 2, y - 10, { s: 6.5, cor: CINZA, alinhar: "centro" });
  const placar = `${d.placarCasa}  x  ${d.placarFora}`;
  escrever(placar, A4.w / 2, y - 34, { f: negrito, s: 20, alinhar: "centro" });
  const lado = (LARGURA - largura(placar, negrito, 20)) / 2 - 16;
  escrever(d.casa.nome, A4.w / 2 - largura(placar, negrito, 20) / 2 - 12, y - 31, { f: negrito, s: 11, alinhar: "dir", max: lado });
  escrever(d.fora.nome, A4.w / 2 + largura(placar, negrito, 20) / 2 + 12, y - 31, { f: negrito, s: 11, max: lado });
  if (temPenaltis)
    escrever(`Pênaltis: ${d.penaltisCasa} x ${d.penaltisFora}`, A4.w / 2, y - 48, { f: negrito, s: 9, alinhar: "centro" });
  y -= altResultado + 10;

  // Contagem por atleta.
  const conta = (tipo: string) => {
    const m = new Map<string, number>();
    for (const e of d.eventos) if (e.tipo === tipo && e.atletaId) m.set(e.atletaId, (m.get(e.atletaId) ?? 0) + 1);
    return m;
  };
  const gols = conta("GOL");
  const amarelos = conta("CARTAO_AMARELO");
  const vermelhos = conta("CARTAO_VERMELHO");

  // Relação de atletas, um time em cada coluna.
  const GAP = 10;
  const wTime = (LARGURA - GAP) / 2;
  const colunas = [
    { rotulo: "Nº", w: 26 },
    { rotulo: "ATLETA", w: wTime - 26 - 3 * 24 },
    { rotulo: "G", w: 24 },
    { rotulo: "CA", w: 24 },
    { rotulo: "CV", w: 24 },
  ];
  const ALT = 13;
  const nLinhas = Math.max(12, d.casa.atletas.length, d.fora.atletas.length);
  espaco(16 + 12 + 12 + ALT * nLinhas + 14);
  const topo = y;
  for (const [i, time] of [d.casa, d.fora].entries()) {
    const x0 = M + i * (wTime + GAP);
    let yy = topo;
    caixa(x0, yy - 16, wTime, 16, FUNDO);
    escrever(`${i === 0 ? "EQUIPE A" : "EQUIPE B"}: ${time.nome}`, x0 + 5, yy - 11.5, { f: negrito, s: 9, max: wTime - 10 });
    yy -= 16;
    escrever(
      time.numerosDoDia ? "Atletas relacionados, com o número usado no jogo" : "Elenco cadastrado (sem relação de antes do jogo)",
      x0 + 5,
      yy - 9,
      { s: 6.5, cor: CINZA, max: wTime - 10 }
    );
    yy -= 12;
    let x = x0;
    for (const c of colunas) {
      caixa(x, yy - 12, c.w, 12, FUNDO);
      escrever(c.rotulo, x + c.w / 2, yy - 8.5, { f: negrito, s: 7, alinhar: "centro" });
      x += c.w;
    }
    yy -= 12;
    for (let r = 0; r < nLinhas; r++) {
      const a = time.atletas[r];
      x = x0;
      const valores = a
        ? [String(a.numero), a.nome, gols.get(a.id), amarelos.get(a.id), vermelhos.get(a.id)].map((v) => (v ? String(v) : ""))
        : ["", "", "", "", ""];
      colunas.forEach((c, ci) => {
        caixa(x, yy - ALT, c.w, ALT);
        if (valores[ci]) {
          if (ci === 1) escrever(valores[ci], x + 4, yy - 9.3, { s: 8, max: c.w - 8 });
          else escrever(valores[ci], x + c.w / 2, yy - 9.3, { f: ci === 0 ? negrito : normal, s: 8, alinhar: "centro" });
        }
        x += c.w;
      });
      yy -= ALT;
    }
    const golsTime = d.eventos.filter((e) => e.tipo === "GOL" && e.timeId === time.id).length;
    escrever(`Gols na súmula: ${golsTime}`, x0 + 4, yy - 10, { s: 7.5, cor: CINZA });
  }
  y = topo - 16 - 12 - 12 - ALT * nLinhas - 18;

  const atletaPorId = new Map([...d.casa.atletas, ...d.fora.atletas].map((a) => [a.id, a]));
  const nomeTime = (id: string) => (id === d.casa.id ? d.casa.nome : d.fora.nome);
  const ordenados = [...d.eventos].sort((a, b) => a.minuto - b.minuto);

  /** Tabela de lances: colunas fixas, uma linha por lance. */
  const tabela = (cab: { rotulo: string; w: number }[], linhas: string[][], vazio: string) => {
    espaco(12 + ALT * Math.max(1, Math.min(linhas.length, 3)));
    let x = M;
    for (const c of cab) {
      caixa(x, y - 12, c.w, 12, FUNDO);
      escrever(c.rotulo, x + c.w / 2, y - 8.5, { f: negrito, s: 7, alinhar: "centro" });
      x += c.w;
    }
    y -= 12;
    if (linhas.length === 0) {
      caixa(M, y - ALT, LARGURA, ALT);
      escrever(vazio, M + 5, y - 9.3, { s: 8, cor: CINZA });
      y -= ALT;
    }
    for (const l of linhas) {
      espaco(ALT);
      x = M;
      cab.forEach((c, ci) => {
        caixa(x, y - ALT, c.w, ALT);
        const centro = c.rotulo.length <= 4;
        if (centro) escrever(l[ci], x + c.w / 2, y - 9.3, { s: 8, alinhar: "centro" });
        else escrever(l[ci], x + 4, y - 9.3, { s: 8, max: c.w - 8 });
        x += c.w;
      });
      y -= ALT;
    }
    y -= 10;
  };

  // Gols, na ordem do jogo, com o placar parcial.
  titulo("GOLS");
  let pc = 0;
  let pf = 0;
  const linhasGols = ordenados
    .filter((e) => e.tipo === "GOL")
    .map((e) => {
      if (e.timeId === d.casa.id) pc++;
      else pf++;
      const a = e.atletaId ? atletaPorId.get(e.atletaId) : undefined;
      return [`${e.minuto}'`, `${pc} x ${pf}`, nomeTime(e.timeId), a ? String(a.numero) : "-", a ? a.nome : "Não identificado"];
    });
  tabela(
    [
      { rotulo: "MIN", w: 36 },
      { rotulo: "PLAC", w: 44 },
      { rotulo: "EQUIPE", w: 160 },
      { rotulo: "Nº", w: 30 },
      { rotulo: "ATLETA", w: LARGURA - 36 - 44 - 160 - 30 },
    ],
    linhasGols,
    "Nenhum gol."
  );

  // Cartões.
  titulo("CARTÕES");
  const linhasCartoes = ordenados
    .filter((e) => e.tipo === "CARTAO_AMARELO" || e.tipo === "CARTAO_VERMELHO")
    .map((e) => {
      const a = e.atletaId ? atletaPorId.get(e.atletaId) : undefined;
      return [`${e.minuto}'`, e.tipo === "CARTAO_AMARELO" ? "Amarelo" : "Vermelho", nomeTime(e.timeId), a ? String(a.numero) : "-", a ? a.nome : "Não identificado"];
    });
  tabela(
    [
      { rotulo: "MIN", w: 36 },
      { rotulo: "CARTÃO", w: 60 },
      { rotulo: "EQUIPE", w: 144 },
      { rotulo: "Nº", w: 30 },
      { rotulo: "ATLETA", w: LARGURA - 36 - 60 - 144 - 30 },
    ],
    linhasCartoes,
    "Nenhum cartão."
  );

  // Observações.
  titulo("OBSERVAÇÕES");
  espaco(48);
  caixa(M, y - 48, LARGURA, 48);
  const semAutor = d.eventos.filter((e) => e.tipo === "GOL" && !e.atletaId).length;
  const golsLancados = d.eventos.filter((e) => e.tipo === "GOL");
  const golsCasa = golsLancados.filter((e) => e.timeId === d.casa.id).length;
  const avisos: string[] = [];
  if (golsCasa !== d.placarCasa || golsLancados.length - golsCasa !== d.placarFora) {
    avisos.push(`Placar (${d.placarCasa} x ${d.placarFora}) diferente dos gols lançados na súmula (${golsCasa} x ${golsLancados.length - golsCasa}).`);
  }
  if (semAutor) avisos.push(`${semAutor} gol(s) sem atleta identificado.`);
  avisos.forEach((t, i) => escrever(t, M + 5, y - 11 - i * 11, { s: 8, max: LARGURA - 10 }));
  y -= 60;

  // Assinaturas.
  espaco(80);
  const wAss = (LARGURA - 30) / 2;
  const assinaturas = ["Árbitro", "Anotador / mesário", `Responsável - ${d.casa.nome}`, `Responsável - ${d.fora.nome}`];
  assinaturas.forEach((rotulo, i) => {
    const x = M + (i % 2) * (wAss + 30);
    const yy = y - 26 - Math.floor(i / 2) * 38;
    linha(x, yy, x + wAss, yy);
    escrever(rotulo, x + wAss / 2, yy - 10, { s: 7.5, cor: CINZA, alinhar: "centro", max: wAss });
  });

  // Rodapé em todas as páginas.
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const t = limpar(`Gerada pelo Citadino em ${d.geradaEm} · página ${i + 1} de ${paginas.length}`);
    p.drawText(t, { x: A4.w / 2 - normal.widthOfTextAtSize(t, 7) / 2, y: M - 16, size: 7, font: normal, color: CINZA });
  });

  return pdf.save();
}

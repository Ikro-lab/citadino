"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Share2, Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/tenant-path";
import { extrairYoutubeId } from "@/lib/youtube";
import { nomeDoAtleta } from "@/lib/labels";
import { EventoVideo } from "@/components/partidas/evento-video";
import { Escudo } from "@/components/times/escudo";

type Time = { id: string; nome: string; escudoUrl: string | null };

export type CobrancaDoFeed = {
  id: string;
  ordem: number;
  timeId: string;
  convertido: boolean;
  videoUrl: string | null;
  atleta: { id: string; nome: string; apelido: string | null; numero: number } | null;
};

/**
 * Disputa de pênaltis em vídeo, uma cobrança por tela, rolando para cima como
 * nos apps de vídeo curto. Só a cobrança da tela (e as vizinhas) monta o player.
 */
export function FeedPenaltis({
  tenantSlug,
  partidaId,
  categoria,
  timeCasa,
  timeFora,
  placarCasa,
  placarFora,
  cobrancas,
  inicial,
}: {
  tenantSlug: string;
  partidaId: string;
  categoria: string;
  timeCasa: Time;
  timeFora: Time;
  placarCasa: number;
  placarFora: number;
  cobrancas: CobrancaDoFeed[];
  /** Índice da cobrança que abre na tela (link da aba Pênaltis). */
  inicial: number;
}) {
  const [ativo, setAtivo] = useState(inicial);
  const rolagemRef = useRef<HTMLDivElement>(null);

  // Placar da disputa depois de cada cobrança.
  const parciais: { casa: number; fora: number }[] = [];
  let casa = 0;
  let fora = 0;
  for (const c of cobrancas) {
    if (c.convertido && c.timeId === timeCasa.id) casa++;
    if (c.convertido && c.timeId === timeFora.id) fora++;
    parciais.push({ casa, fora });
  }
  const vencedor = casa === fora ? null : casa > fora ? timeCasa : timeFora;
  // No topo, o placar até a cobrança da tela (a tela final mostra o resultado).
  const parcialNaTela = parciais[Math.min(ativo, parciais.length - 1)] ?? { casa: 0, fora: 0 };

  // Aberta pelo link de uma cobrança: já começa nela (cada cobrança ocupa uma tela).
  useLayoutEffect(() => {
    const raiz = rolagemRef.current;
    if (raiz && inicial > 0) raiz.scrollTop = inicial * raiz.clientHeight;
  }, [inicial]);

  // A cobrança que ocupa a maior parte da tela é a que toca.
  useEffect(() => {
    const raiz = rolagemRef.current;
    if (!raiz) return;
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) setAtivo(Number((e.target as HTMLElement).dataset.indice));
        }
      },
      { root: raiz, threshold: 0.6 }
    );
    raiz.querySelectorAll("[data-indice]").forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [cobrancas.length]);

  return (
    <div className="fixed inset-x-0 top-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[35] bg-black text-white md:bottom-0">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-1 bg-gradient-to-b from-black/70 to-transparent px-2 pb-6 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <Link
          prefetch={false}
          href={paths.partida(tenantSlug, partidaId)}
          aria-label="Voltar para o jogo"
          className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
        >
          <ArrowLeft size={22} />
        </Link>
        <div className="mx-auto flex items-center gap-2 rounded-full bg-black/40 px-3 py-1.5 text-sm font-semibold tabular-nums">
          <Escudo nome={timeCasa.nome} escudoUrl={timeCasa.escudoUrl} size={18} />
          <span>{parcialNaTela.casa}</span>
          <span className="text-white/60">pênaltis</span>
          <span>{parcialNaTela.fora}</span>
          <Escudo nome={timeFora.nome} escudoUrl={timeFora.escudoUrl} size={18} />
        </div>
        <span className="w-10 shrink-0" />
      </div>

      <div ref={rolagemRef} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {cobrancas.map((c, i) => (
          <ItemCobranca
            key={c.id}
            cobranca={c}
            indice={i}
            ativo={i === ativo}
            perto={Math.abs(i - ativo) <= 1}
            time={c.timeId === timeCasa.id ? timeCasa : timeFora}
            parcial={parciais[i]}
            decisiva={i === cobrancas.length - 1 && vencedor !== null}
            timeCasa={timeCasa}
            timeFora={timeFora}
            tenantSlug={tenantSlug}
            partidaId={partidaId}
          />
        ))}

        <section
          data-indice={cobrancas.length}
          className="flex h-full snap-start snap-always flex-col items-center justify-center gap-3 px-6 text-center"
        >
          <Trophy size={40} className="text-yellow-400" />
          {vencedor ? (
            <>
              <p className="text-2xl font-bold">{vencedor.nome} venceu nos pênaltis</p>
              <p className="text-lg font-semibold tabular-nums">
                {timeCasa.nome} {casa} x {fora} {timeFora.nome}
              </p>
            </>
          ) : (
            <p className="text-2xl font-bold">Disputa de pênaltis</p>
          )}
          <p className="text-sm text-white/70 tabular-nums">
            {categoria}. No tempo normal: {timeCasa.nome} {placarCasa} x {placarFora} {timeFora.nome}
          </p>
          <Link
            prefetch={false}
            href={paths.partida(tenantSlug, partidaId)}
            className="mt-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-white/90"
          >
            Ver o jogo
          </Link>
        </section>
      </div>
    </div>
  );
}

function ItemCobranca({
  cobranca,
  indice,
  ativo,
  perto,
  time,
  parcial,
  decisiva,
  timeCasa,
  timeFora,
  tenantSlug,
  partidaId,
}: {
  cobranca: CobrancaDoFeed;
  indice: number;
  ativo: boolean;
  perto: boolean;
  time: Time;
  parcial: { casa: number; fora: number };
  decisiva: boolean;
  timeCasa: Time;
  timeFora: Time;
  tenantSlug: string;
  partidaId: string;
}) {
  const videoId = extrairYoutubeId(cobranca.videoUrl);
  const capa = videoId ? `url(https://i.ytimg.com/vi/${videoId}/hqdefault.jpg)` : undefined;
  const batedor = cobranca.atleta ? nomeDoAtleta(cobranca.atleta) : null;
  const titulo = cobranca.convertido ? (decisiva ? "Gol da classificação!" : "Gol!") : "Perdeu";
  const placar = `${timeCasa.nome} ${parcial.casa} x ${parcial.fora} ${timeFora.nome}`;

  async function compartilhar() {
    const texto = `Pênaltis, ${cobranca.ordem}ª cobrança: ${titulo} ${batedor ? `${batedor} (${time.nome})` : time.nome}. ${placar}`;
    const url = new URL(paths.penaltis(tenantSlug, partidaId, cobranca.ordem), window.location.origin).toString();
    if (navigator.share) {
      await navigator.share({ title: texto, text: texto, url }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(`${texto} ${url}`).catch(() => {});
  }

  return (
    <section
      data-indice={indice}
      className="relative flex h-full snap-start snap-always items-center justify-center overflow-hidden"
    >
      {/* Fundo: a imagem da live, borrada, para não ficar só tarja preta. */}
      {capa && perto && (
        <div aria-hidden className="absolute inset-0 scale-110 bg-cover bg-center opacity-40 blur-2xl" style={{ backgroundImage: capa }} />
      )}

      <div className="relative w-full max-w-3xl">
        {cobranca.videoUrl && perto ? (
          <EventoVideo url={cobranca.videoUrl} ativo={ativo} className="aspect-video w-full bg-black" />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center bg-black text-sm text-white/60">
            {cobranca.videoUrl ? null : "Sem vídeo desta cobrança"}
          </div>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 pb-5 pt-16">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-xs font-semibold text-white/70">{cobranca.ordem}ª cobrança</p>
          <h2 className={cn("flex items-center gap-2 text-2xl font-bold leading-tight", !cobranca.convertido && "text-red-400")}>
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                cobranca.convertido ? "bg-green-500 text-black" : "bg-red-500 text-white"
              )}
            >
              {cobranca.convertido ? <Check size={18} strokeWidth={3} /> : <X size={18} strokeWidth={3} />}
            </span>
            {titulo}
          </h2>
          <p className="mt-1 flex items-center gap-2 text-sm text-white/90">
            <Escudo nome={time.nome} escudoUrl={time.escudoUrl} size={18} />
            {batedor && cobranca.atleta ? (
              <>
                <Link prefetch={false} href={paths.atleta(tenantSlug, cobranca.atleta.id)} className="font-semibold hover:underline">
                  {batedor}
                </Link>
                <span className="text-white/70">
                  #{cobranca.atleta.numero}, {time.nome}
                </span>
              </>
            ) : (
              <span className="font-semibold">{time.nome}</span>
            )}
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums">Pênaltis: {placar}</p>
        </div>

        <button
          type="button"
          onClick={compartilhar}
          aria-label="Compartilhar"
          className="flex shrink-0 flex-col items-center gap-0.5 text-xs font-semibold"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/40">
            <Share2 size={24} />
          </span>
          Enviar
        </button>
      </div>
    </section>
  );
}

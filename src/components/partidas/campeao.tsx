"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Trophy, X } from "lucide-react";
import { Escudo } from "@/components/times/escudo";

const CORES_CONFETE = ["#f5c542", "#ffe08a", "#f5821f", "#ffffff", "#d4a017"];
const DURACAO_MS = 5000;
const MENOS_MOVIMENTO = "(prefers-reduced-motion: reduce)";

function assinarMovimento(avisar: () => void) {
  const mq = window.matchMedia(MENOS_MOVIMENTO);
  mq.addEventListener("change", avisar);
  return () => mq.removeEventListener("change", avisar);
}

/** Posições fixas (não aleatórias) para o servidor e o navegador desenharem igual. */
const CONFETES = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37) % 100,
  atraso: ((i * 13) % 20) / 10,
  duracao: 2.6 + ((i * 7) % 10) / 6,
  tamanho: 6 + ((i * 5) % 6),
  cor: CORES_CONFETE[i % CORES_CONFETE.length],
  redondo: i % 3 === 0,
}));

/**
 * Campeão da categoria: ao abrir a classificação, uma comemoração em tela cheia
 * com o escudo do time (fecha sozinha em 5s, com toque ou Esc) e, depois dela,
 * um cartão fixo no topo que repete a animação quando tocado. Quem pede menos
 * movimento no aparelho vê só o cartão.
 */
export function CampeaoCelebracao({
  nome,
  escudoUrl,
  categoria,
  resultado,
}: {
  nome: string;
  escudoUrl: string | null;
  categoria: string;
  /** "Final: A 1 x 1 B (4 x 5 pên.)" */
  resultado: string;
}) {
  // No servidor (e na hidratação) conta como "menos movimento": a comemoração só
  // abre no navegador, sozinha, para quem não pediu menos movimento.
  const menosMovimento = useSyncExternalStore(
    assinarMovimento,
    () => window.matchMedia(MENOS_MOVIMENTO).matches,
    () => true
  );
  const [modo, setModo] = useState<"auto" | "aberta" | "fechada">("auto");
  const aberta = modo === "aberta" || (modo === "auto" && !menosMovimento);
  const fechar = useCallback(() => setModo("fechada"), []);

  useEffect(() => {
    if (!aberta) return;
    const tempo = window.setTimeout(fechar, DURACAO_MS);
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => {
      window.clearTimeout(tempo);
      window.removeEventListener("keydown", tecla);
    };
  }, [aberta, fechar]);

  return (
    <>
      <button
        type="button"
        onClick={() => setModo("aberta")}
        className="campeao-cartao flex w-full items-center gap-4 rounded-2xl border border-[#d4a017]/50 px-4 py-3 text-left"
        aria-label={`${nome}, campeão ${categoria}. Ver comemoração`}
      >
        <span className="relative shrink-0">
          <Escudo nome={nome} escudoUrl={escudoUrl} size={56} />
          <Trophy
            size={20}
            aria-hidden
            className="absolute -right-2 -bottom-1 rounded-full bg-[#f5c542] p-0.5 text-[#5c4300]"
          />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-bold tracking-[0.2em] text-[#b8860b] uppercase dark:text-[#f5c542]">
            Campeão
          </span>
          <span className="block truncate text-lg leading-tight font-bold">{nome}</span>
          <span className="block truncate text-xs text-muted">{resultado}</span>
        </span>
      </button>

      {aberta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${nome}, campeão ${categoria}`}
          onClick={fechar}
          className="campeao-overlay fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-[#07080d]/90 backdrop-blur-sm"
        >
          <div aria-hidden className="campeao-raios absolute top-1/2 left-1/2 h-[160vmax] w-[160vmax]" />
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {CONFETES.map((c, i) => (
              <span
                key={i}
                className="campeao-confete absolute -top-6 block"
                style={{
                  left: `${c.left}%`,
                  width: c.tamanho,
                  height: c.redondo ? c.tamanho : c.tamanho * 1.8,
                  background: c.cor,
                  borderRadius: c.redondo ? "9999px" : "2px",
                  animationDelay: `${c.atraso}s`,
                  animationDuration: `${c.duracao}s`,
                }}
              />
            ))}
          </div>

          <div className="relative flex flex-col items-center px-6 text-center">
            <div className="campeao-escudo relative">
              <div aria-hidden className="campeao-brilho absolute inset-[-18%] rounded-full" />
              <Escudo nome={nome} escudoUrl={escudoUrl} size={168} className="relative drop-shadow-2xl" />
            </div>
            <p className="campeao-titulo mt-8 text-5xl font-black tracking-[0.12em] text-[#f5c542] sm:text-6xl">
              CAMPEÃO
            </p>
            <p className="campeao-nome mt-3 text-2xl font-bold text-white">{nome}</p>
            <p className="campeao-nome mt-1 text-sm text-white/70">{categoria}</p>
          </div>

          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </>
  );
}

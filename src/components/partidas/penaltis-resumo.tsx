import Link from "next/link";
import { Check, Play, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { nomeDoAtleta } from "@/lib/labels";
import { paths } from "@/lib/tenant-path";
import type { PartidaDetalhe } from "@/lib/partidas";

/**
 * Aba Pênaltis da partida: as cobranças em ordem, com o placar da disputa, e
 * o atalho para assistir uma por tela (rolando como nos apps de vídeo curto).
 */
export function PenaltisResumo({ partida, tenantSlug }: { partida: PartidaDetalhe; tenantSlug: string }) {
  let casa = 0;
  let fora = 0;
  const linhas = partida.cobrancasPenalti.map((c) => {
    const isCasa = c.timeId === partida.timeCasa.id;
    if (c.convertido) {
      if (isCasa) casa++;
      else fora++;
    }
    return { ...c, isCasa, casa, fora };
  });

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Disputa de pênaltis</h2>
          <p className="text-sm text-muted tabular-nums">
            {partida.timeCasa.nome} {casa} x {fora} {partida.timeFora.nome}
          </p>
        </div>
        <Link
          prefetch={false}
          href={paths.penaltis(tenantSlug, partida.id)}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          <Play size={16} fill="currentColor" />
          Assistir
        </Link>
      </div>

      <ol className="flex flex-col">
        {linhas.map((c) => (
          <li key={c.id} className="border-t border-border first:border-0">
            <Link
              prefetch={false}
              href={paths.penaltis(tenantSlug, partida.id, c.ordem)}
              className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-field"
            >
              <span className="w-6 shrink-0 text-xs font-semibold text-muted tabular-nums">{c.ordem}ª</span>
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  c.convertido ? "bg-success/15 text-success" : "bg-danger/15 text-danger"
                )}
                aria-label={c.convertido ? "Gol" : "Perdeu"}
              >
                {c.convertido ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {c.atleta ? nomeDoAtleta(c.atleta) : c.isCasa ? partida.timeCasa.nome : partida.timeFora.nome}
                </span>
                {c.atleta && (
                  <span className="block truncate text-xs text-muted">
                    {c.isCasa ? partida.timeCasa.nome : partida.timeFora.nome}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {c.casa} x {c.fora}
              </span>
              {c.videoUrl && <Play size={14} className="shrink-0 text-muted" aria-label="Tem vídeo" />}
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

import Link from "next/link";
import { cn } from "@/lib/utils";
import { FormaRecente } from "@/components/partidas/forma-recente";
import { LiveMinuto } from "@/components/partidas/live-minuto";
import { FavoritoStar } from "@/components/partidas/favorito-star";
import { Escudo } from "@/components/times/escudo";
import { formatHora } from "@/lib/date-utils";
import type { FeedPartida } from "@/lib/partidas";
import { paths } from "@/lib/tenant-path";
import { classeEliminado, eliminado, temPenaltis, vencedor } from "@/lib/resultado";

type Tom = "vivo" | "vence" | "perde" | "neutro";

function LinhaTime({
  nome,
  escudoUrl,
  forma,
  tom,
  eliminado,
}: {
  nome: string;
  escudoUrl: string | null;
  forma: ("V" | "E" | "D")[];
  tom: Tom;
  eliminado: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2", eliminado && classeEliminado)}>
      <Escudo nome={nome} escudoUrl={escudoUrl} size={18} />
      <span className={cn("truncate text-sm", tom === "perde" ? "text-muted" : "text-foreground", tom === "vence" && "font-semibold")}>
        {nome}
      </span>
      <FormaRecente resultados={forma} />
    </div>
  );
}

function Placar({ valor, penaltis, tom }: { valor: number; penaltis: number | null; tom: Tom }) {
  return (
    <span
      className={cn(
        "font-display text-lg leading-none font-bold tabular-nums",
        tom === "vivo" && "text-live",
        tom === "perde" && "text-muted"
      )}
    >
      {penaltis !== null && <span className="mr-1 align-top text-[11px] font-semibold text-muted">({penaltis})</span>}
      {valor}
    </span>
  );
}

export function MatchRow({
  partida,
  forma,
  tenantSlug,
}: {
  partida: FeedPartida & { previstoEm?: Date | string | null };
  forma: Record<string, ("V" | "E" | "D")[]>;
  tenantSlug: string;
}) {
  const aoVivo = partida.status === "AO_VIVO";
  const encerrada = partida.status === "ENCERRADA";
  const showScore = partida.status !== "AGENDADA" && partida.status !== "ADIADA";

  // Empate decidido nos pênaltis também tem vencedor.
  const ganhou = vencedor(partida);
  const tom = (lado: "casa" | "fora"): Tom =>
    aoVivo ? "vivo" : !ganhou ? "neutro" : ganhou === lado ? "vence" : "perde";
  const tomCasa = tom("casa");
  const tomFora = tom("fora");
  const fora = eliminado(partida);
  const penaltis = temPenaltis(partida);

  return (
    <div className="flex items-center border-b border-border last:border-0">
      <Link
        prefetch={false}
        href={paths.partida(tenantSlug, partida.id)}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 hover:bg-field"
      >
        {/* Horário/status separado dos times por um fio, como num placar eletrônico. */}
        <div className="flex w-11 shrink-0 flex-col items-center border-r border-border pr-3 text-xs tabular-nums">
          {aoVivo ? (
            <LiveMinuto partida={partida} compacto />
          ) : encerrada ? (
            <span className="text-muted">Fim</span>
          ) : partida.status === "ADIADA" ? (
            <span className="text-live">Adiada</span>
          ) : partida.previstoEm ? (
            // Atrasado pelos jogos anteriores: horário marcado riscado e o previsto.
            <>
              <span className="text-[10px] text-muted line-through">{formatHora(partida.dataHora)}</span>
              <span className="font-semibold text-accent-dark" title="Previsão pelo atraso dos jogos anteriores">
                {formatHora(partida.previstoEm)}
              </span>
            </>
          ) : (
            <span className="font-medium">{formatHora(partida.dataHora)}</span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <LinhaTime
            nome={partida.timeCasa.nome}
            escudoUrl={partida.timeCasa.escudoUrl}
            forma={forma[partida.timeCasa.id] ?? []}
            tom={tomCasa}
            eliminado={fora === "casa"}
          />
          <LinhaTime
            nome={partida.timeFora.nome}
            escudoUrl={partida.timeFora.escudoUrl}
            forma={forma[partida.timeFora.id] ?? []}
            tom={tomFora}
            eliminado={fora === "fora"}
          />
        </div>

        {showScore && (
          <div className={cn("flex shrink-0 flex-col items-end gap-2", penaltis ? "w-12" : "w-6")}>
            <Placar valor={partida.placarCasa} penaltis={penaltis ? partida.penaltisCasa : null} tom={tomCasa} />
            <Placar valor={partida.placarFora} penaltis={penaltis ? partida.penaltisFora : null} tom={tomFora} />
          </div>
        )}
      </Link>

      <FavoritoStar partidaId={partida.id} />
    </div>
  );
}

import { Badge } from "@/components/ui/badge";
import { EventoIcon } from "@/components/partidas/evento-icon";
import { textoPenaltis } from "@/lib/resultado";
import { nomeDoAtleta, statusPartida, tipoEventoLabel, type StatusPartida, type TipoEvento } from "@/lib/labels";

/** Cabeçalho de placar das súmulas (admin e treinador). */
export function SumulaPlacar({
  partida,
}: {
  partida: {
    status: StatusPartida;
    intervaloEm?: Date | null;
    segundoTempoEm?: Date | null;
    placarCasa: number;
    placarFora: number;
    penaltisCasa?: number | null;
    penaltisFora?: number | null;
    timeCasa: { nome: string };
    timeFora: { nome: string };
    categoria: { nome: string };
  };
}) {
  const status = statusPartida[partida.status];
  const penaltis = textoPenaltis(partida);
  const label =
    partida.status !== "AO_VIVO"
      ? status.label
      : partida.segundoTempoEm
        ? "Ao vivo · 2º tempo"
        : partida.intervaloEm
          ? "Intervalo"
          : "Ao vivo · 1º tempo";
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Badge variant="accent">{partida.categoria.nome}</Badge>
        <Badge variant={status.variant} pulse={partida.status === "AO_VIVO"}>
          {label}
        </Badge>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
        <p className="line-clamp-2 text-sm font-semibold">{partida.timeCasa.nome}</p>
        <p className="font-display text-4xl font-extrabold leading-none tabular-nums">
          {partida.placarCasa}
          <span className="mx-1 text-muted">–</span>
          {partida.placarFora}
        </p>
        <p className="line-clamp-2 text-sm font-semibold">{partida.timeFora.nome}</p>
      </div>
      {penaltis && <p className="mt-1 text-center text-sm font-semibold text-muted tabular-nums">{penaltis}</p>}
    </>
  );
}

/** Um lance já registrado na súmula; ações (vídeo, remover) descem no celular. */
export function EventoRegistrado({
  evento,
  children,
}: {
  evento: {
    tipo: string;
    minuto: number;
    time: { nome: string };
    atleta: { nome: string; apelido?: string | null; numero: number } | null;
  };
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="w-8 shrink-0 font-semibold text-muted tabular-nums">{evento.minuto}&apos;</span>
        <span className="mt-0.5 flex w-4 shrink-0 justify-center">
          <EventoIcon tipo={evento.tipo} />
        </span>
        <span className="min-w-0">
          <span className="block font-medium">
            {evento.atleta
              ? `${nomeDoAtleta(evento.atleta)} (#${evento.atleta.numero})`
              : tipoEventoLabel[evento.tipo as TipoEvento] ?? tipoEventoLabel.OUTRO}
          </span>
          <span className="block text-xs text-muted">
            {tipoEventoLabel[evento.tipo as TipoEvento] ?? tipoEventoLabel.OUTRO}, {evento.time.nome}
          </span>
        </span>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{children}</div>}
    </div>
  );
}

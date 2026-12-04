import Link from "next/link";
import { notFound } from "next/navigation";
import { AtSign, Goal } from "lucide-react";
import { getTenantBySlug } from "@/lib/tenant";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { paths } from "@/lib/tenant-path";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AtletaAvatar } from "@/components/atletas/atleta-avatar";
import { EventoVideo } from "@/components/partidas/evento-video";
import { CartaoIcon, EventoIcon } from "@/components/partidas/evento-icon";
import { calcularIdade } from "@/lib/utils";
import { TIMEZONE } from "@/lib/date-utils";
import { nomeDoAtleta, posicaoLabel, tipoEventoLabel, type PosicaoAtleta, type TipoEvento } from "@/lib/labels";

export default async function AtletaPage({
  params,
}: {
  params: Promise<{ tenant: string; id: string }>;
}) {
  const { tenant: tenantSlug, id } = await params;
  const tenant = await getTenantBySlug(tenantSlug);
  const db = getTenantPrisma(tenant.id);

  const atleta = await db.atleta.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      apelido: true,
      numero: true,
      posicao: true,
      fotoUrl: true,
      instagram: true,
      dataNascimento: true,
      time: { select: { id: true, nome: true, categoria: { select: { nome: true } } } },
    },
  });

  if (!atleta) notFound();

  const [gols, amarelos, vermelhos, jogosDoTime, eventos] = await Promise.all([
    db.eventoPartida.count({ where: { atletaId: id, tipo: "GOL" } }),
    db.eventoPartida.count({ where: { atletaId: id, tipo: "CARTAO_AMARELO" } }),
    db.eventoPartida.count({ where: { atletaId: id, tipo: "CARTAO_VERMELHO" } }),
    db.partida.count({
      where: {
        status: "ENCERRADA",
        OR: [{ timeCasaId: atleta.time.id }, { timeForaId: atleta.time.id }],
      },
    }),
    db.eventoPartida.findMany({
      where: { atletaId: id },
      orderBy: { partida: { dataHora: "desc" } },
      select: {
        id: true,
        tipo: true,
        minuto: true,
        videoUrl: true,
        descricao: true,
        timeId: true,
        partida: {
          select: {
            id: true,
            dataHora: true,
            timeCasaId: true,
            timeForaId: true,
            timeCasa: { select: { nome: true } },
            timeFora: { select: { nome: true } },
          },
        },
      },
    }),
  ]);

  // Instagram de menor de idade não aparece: expõe o adolescente a contato de
  // desconhecidos e pesa contra o melhor interesse (LGPD, art. 14).
  const menor = atleta.dataNascimento ? calcularIdade(atleta.dataNascimento) < 18 : false;
  const instagramHandle = menor ? null : atleta.instagram?.replace(/^@/, "").trim();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
      <Card className="text-center">
        <div className="mx-auto mb-3 w-fit">
          <AtletaAvatar nome={nomeDoAtleta(atleta)} fotoUrl={atleta.fotoUrl} size={88} className="text-2xl" />
        </div>
        <h1 className="text-2xl font-semibold leading-tight tracking-tight">{nomeDoAtleta(atleta)}</h1>
        {atleta.apelido && <p className="text-sm text-muted">{atleta.nome}</p>}
        <p className="text-sm text-muted">
          <span className="tabular-nums">#{atleta.numero}</span>, {posicaoLabel[atleta.posicao as PosicaoAtleta]} do{" "}
          {atleta.time.nome}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <Badge variant="accent">{atleta.time.categoria.nome}</Badge>
          {atleta.dataNascimento && (
            <Badge variant="neutral">{calcularIdade(atleta.dataNascimento)} anos</Badge>
          )}
        </div>

        {instagramHandle && (
          <a
            href={`https://instagram.com/${instagramHandle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium hover:bg-field"
          >
            <AtSign size={16} />
            {instagramHandle}
          </a>
        )}
      </Card>

      <Card className="grid grid-cols-3 divide-x divide-border p-0 text-center">
        <div className="py-4">
          <p className="flex items-center justify-center gap-1.5 font-display text-3xl font-bold tabular-nums">
            <Goal size={18} aria-hidden className="text-accent" />
            {gols}
          </p>
          <p className="text-xs text-muted">Gols</p>
        </div>
        <div className="py-4">
          <p className="flex items-center justify-center gap-1.5 font-display text-3xl font-bold tabular-nums">
            <CartaoIcon cor="amarelo" />
            {amarelos}
          </p>
          <p className="text-xs text-muted">Amarelos</p>
        </div>
        <div className="py-4">
          <p className="flex items-center justify-center gap-1.5 font-display text-3xl font-bold tabular-nums">
            <CartaoIcon cor="vermelho" />
            {vermelhos}
          </p>
          <p className="text-xs text-muted">Vermelhos</p>
        </div>
      </Card>

      <p className="px-1 text-sm text-muted">
        {jogosDoTime === 1
          ? `O ${atleta.time.nome} tem 1 partida encerrada nesta temporada.`
          : `O ${atleta.time.nome} tem ${jogosDoTime} partidas encerradas nesta temporada.`}
      </p>

      <Card>
        <h2 className="mb-3 font-semibold">Gols e lances</h2>
        {eventos.length === 0 ? (
          <p className="text-sm text-muted">Nenhum gol ou lance registrado ainda.</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {eventos.map((e) => {
              const label = tipoEventoLabel[e.tipo as TipoEvento] ?? tipoEventoLabel.OUTRO;
              const adversario =
                e.timeId === e.partida.timeCasaId
                  ? e.partida.timeFora.nome
                  : e.partida.timeCasa.nome;
              const data = new Date(e.partida.dataHora).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                timeZone: TIMEZONE,
              });

              return (
                <li key={e.id} className="flex flex-col gap-2 text-sm">
                  <Link
                    prefetch={false}
                    href={paths.partida(tenantSlug, e.partida.id)}
                    className="flex items-start gap-3 hover:text-accent"
                  >
                    <span className="mt-0.5 flex w-4 shrink-0 justify-center">
                      <EventoIcon tipo={e.tipo} />
                    </span>
                    <div>
                      <p className="font-medium">
                        {label} aos <span className="tabular-nums">{e.minuto}&apos;</span>
                      </p>
                      <p className="text-xs text-muted">
                        Contra {adversario}, {data}
                        {e.descricao ? `. ${e.descricao}` : ""}
                      </p>
                    </div>
                  </Link>
                  {e.videoUrl && (
                    <EventoVideo url={e.videoUrl} className="aspect-video max-h-64 w-full rounded-lg bg-black" />
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}

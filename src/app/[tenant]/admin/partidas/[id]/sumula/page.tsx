import Link from "next/link";
import { notFound } from "next/navigation";
import { paths } from "@/lib/tenant-path";
import { acaoLinkClass } from "@/components/partidas/partida-list-item";
import { getTenantBySlug } from "@/lib/tenant";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { DeleteButton } from "@/components/ui/delete-button";
import { SumulaForm } from "@/components/partidas/sumula-form";
import { SumulaPlacar, EventoRegistrado } from "@/components/partidas/sumula-parts";
import { VideoUploadButton } from "@/components/partidas/video-upload-button";
import { TransmissaoCard } from "@/components/partidas/transmissao-card";
import { ClipeYoutubeAjuste } from "@/components/partidas/clipe-youtube-ajuste";
import { getAtletasSuspensosIds } from "@/lib/artilharia";
import { extrairYoutubeId } from "@/lib/youtube";
import {
  iniciarPartida,
  encerrarPrimeiroTempo,
  iniciarSegundoTempo,
  encerrarPartida,
  adiarPartida,
  setPenaltis,
  deleteEvento,
  setEventoAtleta,
} from "@/lib/actions/partidas";
import { TrocarAtletaEvento } from "@/components/partidas/trocar-atleta-evento";
import { CompartilharGol } from "@/components/partidas/compartilhar-gol";
import { nomeDoAtleta } from "@/lib/labels";
import { tempoDeJogo } from "@/lib/escalacao";
import { STATUS_ESPERANDO } from "@/lib/gols-sugeridos";

export default async function SumulaPage({
  params,
}: {
  params: Promise<{ tenant: string; id: string }>;
}) {
  const { tenant: tenantSlug, id } = await params;
  const tenant = await getTenantBySlug(tenantSlug);
  const db = getTenantPrisma(tenant.id);

  const partida = await db.partida.findUnique({
    where: { id },
    include: {
      categoria: { select: { nome: true } },
      timeCasa: { include: { atletas: { orderBy: { numero: "asc" }, omit: { documentoUrl: true, comprovanteEnderecoUrl: true } } } },
      timeFora: { include: { atletas: { orderBy: { numero: "asc" }, omit: { documentoUrl: true, comprovanteEnderecoUrl: true } } } },
      eventos: {
        orderBy: { minuto: "asc" },
        include: { atleta: true, time: { select: { nome: true } } },
      },
    },
  });

  if (!partida) notFound();
  const tempo = tempoDeJogo(partida);
  const golsPendentes = await db.golSugerido.findMany({
    where: { partidaId: id, status: { in: STATUS_ESPERANDO } },
    orderBy: { createdAt: "asc" },
  });

  const suspensos = await getAtletasSuspensosIds(tenant.id, partida.categoriaId, partida);
  const timeCasaDisponivel = {
    ...partida.timeCasa,
    atletas: partida.timeCasa.atletas.filter((a) => !suspensos.has(a.id)),
  };
  const timeForaDisponivel = {
    ...partida.timeFora,
    atletas: partida.timeFora.atletas.filter((a) => !suspensos.has(a.id)),
  };
  const suspensosNestaPartida = [...partida.timeCasa.atletas, ...partida.timeFora.atletas].filter(
    (a) => suspensos.has(a.id)
  );

  return (
    <div className="flex flex-col gap-6">
      {golsPendentes.length > 0 && (
        <Card className="border-live">
          <h2 className="mb-2 font-semibold">Gols da transmissão esperando aprovação</h2>
          <div className="flex flex-col gap-2">
            {golsPendentes.map((g) => (
              <Link key={g.id} href={paths.admin.golSugerido(tenantSlug, g.id)} className={acaoLinkClass}>
                Gol de {g.timeId === partida.timeCasaId ? partida.timeCasa.nome : partida.timeFora.nome} ({g.placarCasa} x{" "}
                {g.placarFora}): {g.status === "CLIPE" ? "escolher quem fez" : "conferir"}
              </Link>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <SumulaPlacar partida={partida} />

        {(partida.status === "AGENDADA" || partida.status === "AO_VIVO") && (
          <div className={`mt-4 grid gap-2 ${partida.status === "AGENDADA" ? "grid-cols-2" : "grid-cols-1"}`}>
            {partida.status === "AGENDADA" && (
              <>
                <form action={iniciarPartida.bind(null, id)}>
                  <Button type="submit" size="lg" className="w-full">
                    Iniciar partida
                  </Button>
                </form>
                <form action={adiarPartida.bind(null, id)}>
                  <Button type="submit" variant="secondary" size="lg" className="w-full">
                    Adiar
                  </Button>
                </form>
              </>
            )}
            {partida.status === "AO_VIVO" && tempo === "1T" && (
              <form action={encerrarPrimeiroTempo.bind(null, id)}>
                <Button type="submit" size="lg" className="w-full">
                  Encerrar 1º tempo
                </Button>
              </form>
            )}
            {partida.status === "AO_VIVO" && tempo === "INTERVALO" && (
              <form action={iniciarSegundoTempo.bind(null, id)}>
                <Button type="submit" size="lg" className="w-full">
                  Iniciar 2º tempo
                </Button>
              </form>
            )}
            {partida.status === "AO_VIVO" && (
              <form action={encerrarPartida.bind(null, id)}>
                <Button type="submit" variant="secondary" size="lg" className="w-full">
                  Encerrar partida
                </Button>
              </form>
            )}
          </div>
        )}
      </Card>

      {/* Empate no tempo normal: o mata-mata decide nos pênaltis. */}
      {(partida.status === "AO_VIVO" || partida.status === "ENCERRADA") && partida.placarCasa === partida.placarFora && (
        <Card>
          <h2 className="mb-1 font-semibold">Pênaltis</h2>
          <p className="mb-3 text-xs text-muted">
            Gols de cada time na disputa. Deixe os dois em branco e salve para apagar.
          </p>
          <form action={setPenaltis.bind(null, id)} className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <Label htmlFor="penaltisCasa">{partida.timeCasa.nome}</Label>
                <Input
                  id="penaltisCasa"
                  name="penaltisCasa"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={99}
                  defaultValue={partida.penaltisCasa ?? ""}
                  className="text-center"
                />
              </div>
              <span className="pb-3 text-muted">x</span>
              <div>
                <Label htmlFor="penaltisFora">{partida.timeFora.nome}</Label>
                <Input
                  id="penaltisFora"
                  name="penaltisFora"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={99}
                  defaultValue={partida.penaltisFora ?? ""}
                  className="text-center"
                />
              </div>
            </div>
            <Button type="submit" variant="secondary" size="lg" className="w-full">
              Salvar pênaltis
            </Button>
          </form>
        </Card>
      )}

      {/* Antes e durante o jogo, a live fica no topo: precisa estar configurada antes do 1º gol. */}
      {partida.status !== "ENCERRADA" && <TransmissaoCard partida={partida} />}

      {(partida.status === "AO_VIVO" || partida.status === "AGENDADA") && (
        <Card>
          <h2 className="mb-3 font-semibold">Registrar lance</h2>
          {suspensosNestaPartida.length > 0 && (
            <p className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
              Suspensos por cartão, fora da lista: {suspensosNestaPartida.map((a) => a.nome).join(", ")}
            </p>
          )}
          <SumulaForm partidaId={id} timeCasa={timeCasaDisponivel} timeFora={timeForaDisponivel} />
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">Lances registrados</h2>
        <div className="flex flex-col gap-2">
          {partida.eventos.map((e) => (
            <EventoRegistrado key={e.id} evento={e}>
              {e.tipo !== "SUBSTITUICAO" && (
                <TrocarAtletaEvento
                  action={setEventoAtleta.bind(null, e.id, id)}
                  atletaId={e.atletaId}
                  atletas={(e.timeId === partida.timeCasaId ? partida.timeCasa : partida.timeFora).atletas.map(
                    (a) => ({ id: a.id, nome: a.nome, apelido: a.apelido, numero: a.numero })
                  )}
                />
              )}
              {e.tipo === "GOL" && (
                <CompartilharGol
                  caminho={paths.gol(tenantSlug, e.id)}
                  texto={`Gol de ${e.atleta ? `${nomeDoAtleta(e.atleta)} (${e.time.nome})` : e.time.nome}! ${partida.timeCasa.nome} x ${partida.timeFora.nome}`}
                />
              )}
              {e.videoUrl && extrairYoutubeId(e.videoUrl) ? (
                <ClipeYoutubeAjuste eventoId={e.id} videoUrl={e.videoUrl} />
              ) : (
                <VideoUploadButton eventoId={e.id} videoUrl={e.videoUrl} />
              )}
              <DeleteButton action={deleteEvento.bind(null, e.id, id)} />
            </EventoRegistrado>
          ))}
          {partida.eventos.length === 0 && (
            <p className="text-sm text-muted">Nenhum lance registrado ainda.</p>
          )}
        </div>
      </Card>

      {partida.status === "ENCERRADA" && <TransmissaoCard partida={partida} />}
    </div>
  );
}

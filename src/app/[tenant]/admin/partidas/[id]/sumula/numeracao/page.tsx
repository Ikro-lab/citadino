import { notFound } from "next/navigation";
import { getTenantBySlug } from "@/lib/tenant";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { paths } from "@/lib/tenant-path";
import { getAtletasSuspensosIds } from "@/lib/artilharia";
import { salvarNumeracao } from "@/lib/actions/partidas";
import { NumeracaoForm } from "@/components/partidas/numeracao-form";
import { formatDataHoraCurta } from "@/lib/date-utils";

/**
 * Súmula de antes do jogo: todos os atletas cadastrados dos dois times, para
 * marcar quem joga e o número da camisa naquele dia.
 */
export default async function NumeracaoPage({
  params,
}: {
  params: Promise<{ tenant: string; id: string }>;
}) {
  const { tenant: tenantSlug, id } = await params;
  const tenant = await getTenantBySlug(tenantSlug);
  const db = getTenantPrisma(tenant.id);

  const elenco = {
    orderBy: [{ numero: "asc" as const }, { nome: "asc" as const }],
    select: { id: true, nome: true, apelido: true, numero: true },
  };
  const partida = await db.partida.findUnique({
    where: { id },
    include: {
      categoria: { select: { nome: true } },
      timeCasa: { select: { id: true, nome: true, atletas: elenco } },
      timeFora: { select: { id: true, nome: true, atletas: elenco } },
      relacionados: { select: { atletaId: true, numero: true } },
    },
  });
  if (!partida) notFound();

  const suspensos = await getAtletasSuspensosIds(tenant.id, partida.categoriaId, partida);
  const salvos = new Map(partida.relacionados.map((r) => [r.atletaId, r.numero]));
  const times = [partida.timeCasa, partida.timeFora].map((t) => ({
    id: t.id,
    nome: t.nome,
    atletas: t.atletas.map((a) => ({
      ...a,
      numeroDia: salvos.get(a.id) ?? null,
      suspenso: suspensos.has(a.id),
    })),
  }));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Súmula do jogo</h1>
        <p className="text-sm text-muted">
          {partida.categoria.nome} · {partida.timeCasa.nome} x {partida.timeFora.nome} · {formatDataHoraCurta(partida.dataHora)}
        </p>
        <p className="mt-2 text-sm text-muted">
          Marque quem vai jogar e confira o número da camisa de cada um no dia. Os lances e a súmula em PDF usam esses
          números.
        </p>
      </div>
      <NumeracaoForm
        action={salvarNumeracao.bind(null, id)}
        times={times}
        voltarHref={paths.admin.partidaSumula(tenantSlug, id)}
      />
    </div>
  );
}

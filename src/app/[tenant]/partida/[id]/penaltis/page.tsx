import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTenantBySlug } from "@/lib/tenant";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { FeedPenaltis } from "@/components/partidas/feed-penaltis";

type Props = {
  params: Promise<{ tenant: string; id: string }>;
  searchParams: Promise<{ c?: string }>;
};

async function buscar(tenantSlug: string, id: string) {
  const tenant = await getTenantBySlug(tenantSlug);
  const db = getTenantPrisma(tenant.id);
  return db.partida.findUnique({
    where: { id },
    select: {
      id: true,
      placarCasa: true,
      placarFora: true,
      categoria: { select: { nome: true } },
      timeCasa: { select: { id: true, nome: true, escudoUrl: true } },
      timeFora: { select: { id: true, nome: true, escudoUrl: true } },
      cobrancasPenalti: {
        orderBy: { ordem: "asc" },
        select: {
          id: true,
          ordem: true,
          timeId: true,
          convertido: true,
          videoUrl: true,
          atleta: { select: { id: true, nome: true, apelido: true, numero: true } },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantSlug, id } = await params;
  const partida = await buscar(tenantSlug, id);
  if (!partida) return {};
  const titulo = `Pênaltis: ${partida.timeCasa.nome} x ${partida.timeFora.nome}`;
  return { title: titulo, description: `Todas as cobranças em vídeo. ${partida.categoria.nome}.` };
}

export default async function PenaltisPage({ params, searchParams }: Props) {
  const { tenant: tenantSlug, id } = await params;
  const { c } = await searchParams;
  const partida = await buscar(tenantSlug, id);
  if (!partida || partida.cobrancasPenalti.length === 0) notFound();

  const inicial = Math.max(0, partida.cobrancasPenalti.findIndex((cob) => String(cob.ordem) === c));

  return (
    <FeedPenaltis
      tenantSlug={tenantSlug}
      partidaId={partida.id}
      categoria={partida.categoria.nome}
      timeCasa={partida.timeCasa}
      timeFora={partida.timeFora}
      placarCasa={partida.placarCasa}
      placarFora={partida.placarFora}
      cobrancas={partida.cobrancasPenalti}
      inicial={inicial}
    />
  );
}

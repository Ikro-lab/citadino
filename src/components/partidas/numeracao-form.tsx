"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { cn } from "@/lib/utils";

type Atleta = {
  id: string;
  nome: string;
  apelido: string | null;
  /** Número do cadastro. */
  numero: number;
  /** Número já salvo para este jogo (null = não relacionado). */
  numeroDia: number | null;
  suspenso: boolean;
};
type Time = { id: string; nome: string; atletas: Atleta[] };
type Linha = { joga: boolean; numero: string };
type Estado = { erro?: string; ok?: boolean };

export function NumeracaoForm({
  action,
  times,
  voltarHref,
}: {
  action: (anterior: Estado, formData: FormData) => Promise<Estado>;
  times: Time[];
  voltarHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [linhas, setLinhas] = useState<Record<string, Linha>>(() => {
    const inicial: Record<string, Linha> = {};
    for (const t of times)
      for (const a of t.atletas)
        inicial[a.id] = { joga: a.numeroDia !== null, numero: String(a.numeroDia ?? a.numero) };
    return inicial;
  });

  const mudar = (id: string, parcial: Partial<Linha>) => setLinhas((l) => ({ ...l, [id]: { ...l[id], ...parcial } }));

  // Números repetidos entre os marcados de cada time.
  const repetidos = useMemo(() => {
    const ids = new Set<string>();
    for (const t of times) {
      const porNumero = new Map<string, string[]>();
      for (const a of t.atletas) {
        const l = linhas[a.id];
        if (!l.joga || !l.numero) continue;
        porNumero.set(l.numero, [...(porNumero.get(l.numero) ?? []), a.id]);
      }
      for (const lista of porNumero.values()) if (lista.length > 1) lista.forEach((id) => ids.add(id));
    }
    return ids;
  }, [linhas, times]);

  return (
    <form
      // Envio pelo onSubmit: com `action`, o React limpa o formulário depois de
      // salvar e as caixas apareceriam desmarcadas, mesmo salvas.
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => formAction(dados));
      }}
      className="flex flex-col gap-6"
    >
      {times.map((t) => {
        const marcados = t.atletas.filter((a) => linhas[a.id].joga).length;
        const disponiveis = t.atletas.filter((a) => !a.suspenso);
        const todos = disponiveis.length > 0 && disponiveis.every((a) => linhas[a.id].joga);
        return (
          <section key={t.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-semibold">{t.nome}</h2>
                <p className="text-xs text-muted">
                  {marcados} de {t.atletas.length} relacionados
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => disponiveis.forEach((a) => mudar(a.id, { joga: !todos }))}
              >
                {todos ? "Desmarcar todos" : "Marcar todos"}
              </Button>
            </div>
            {t.atletas.length === 0 && <p className="text-sm text-muted">Nenhum atleta no elenco.</p>}
            <ul className="flex flex-col divide-y divide-border">
              {t.atletas.map((a) => {
                const l = linhas[a.id];
                const repetido = repetidos.has(a.id);
                return (
                  <li key={a.id} className={cn("flex items-center gap-3 py-2", !l.joga && "opacity-60")}>
                    <input
                      type="checkbox"
                      name="joga"
                      value={a.id}
                      checked={l.joga}
                      disabled={a.suspenso}
                      onChange={(e) => mudar(a.id, { joga: e.target.checked })}
                      aria-label={`${a.nome} joga`}
                      className="size-5 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{a.apelido || a.nome}</span>
                      <span className="block truncate text-xs text-muted">
                        {a.suspenso ? "Suspenso por cartão" : `${a.apelido ? `${a.nome} · ` : ""}cadastro #${a.numero}`}
                      </span>
                    </span>
                    <label className="flex shrink-0 items-center gap-1 text-sm text-muted">
                      #
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={999}
                        name={`numero_${a.id}`}
                        value={l.numero}
                        disabled={a.suspenso}
                        onChange={(e) => mudar(a.id, { numero: e.target.value, joga: true })}
                        aria-label={`Número de ${a.nome} no jogo`}
                        className={cn(
                          "h-10 w-16 rounded-lg border border-transparent bg-field px-2 text-center text-base font-semibold text-foreground tabular-nums outline-none focus:border-accent focus:bg-surface",
                          repetido && "border-danger bg-danger/10 text-danger"
                        )}
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <div className="sticky bottom-3 z-10 flex flex-col gap-2 rounded-2xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur">
        <FormError message={state.erro ?? (repetidos.size ? "Há números repetidos no mesmo time (em vermelho)." : null)} />
        {state.ok && !pending && <p className="text-sm text-accent">Súmula salva. Os lances usam esses números.</p>}
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-1" disabled={pending || repetidos.size > 0}>
            {pending ? "Salvando..." : "Salvar súmula"}
          </Button>
          <Link
            href={voltarHref}
            className="inline-flex h-12 items-center rounded-full bg-field px-5 text-sm font-medium text-foreground"
          >
            Voltar
          </Link>
        </div>
      </div>
    </form>
  );
}

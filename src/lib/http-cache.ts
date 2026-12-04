/**
 * Cabeçalhos das rotas públicas consultadas repetidamente durante jogo ao vivo
 * (feed, partida, enquete). A CDN da Vercel guarda a resposta por 10s: com 100
 * ou 10 mil torcedores olhando o mesmo jogo, a função roda ~1 vez a cada 10s
 * em vez de uma por celular (cabe no plano Hobby). O navegador não guarda nada
 * (max-age=0), então cada atualização passa pela CDN e vê no máximo ~10s de atraso.
 */
export const CACHE_AO_VIVO = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "CDN-Cache-Control": "max-age=10, stale-while-revalidate=20",
} as const;

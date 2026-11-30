// Regras "Kings League": cartas secretas, dado no fim do jogo, gol dobro nos minutos finais
// e shootout no lugar do pênalti comum. Tudo opcional (config.kings).

export const CARTAS = {
  dobro: { nome: 'Gol dobro', texto: 'Seus gols valem 2 pelos próximos 5 minutos.', icone: '×2' },
  penalti: { nome: 'Pênalti', texto: 'Um pênalti a seu favor, agora.', icone: '⚽' },
  expulsao: { nome: 'Fora por 5 min', texto: 'O melhor jogador do rival sai por 5 minutos.', icone: '⏱' },
  var: { nome: 'VAR', texto: 'Anula o último gol que você sofreu.', icone: '📺' },
  roubar: { nome: 'Roubar carta', texto: 'Rouba a carta secreta do rival (se ele ainda não usou).', icone: '🃏' },
};
export const IDS_CARTAS = Object.keys(CARTAS);

// Quanto o jogo abre conforme o dado (menos gente em campo = mais gol)
export const DADO_MULT = { 1: 3.2, 2: 2.6, 3: 2.1, 4: 1.7, 5: 1.35, 6: 1.15 };
export const MIN_DADO = 80;
export const MIN_DOBRO_FINAL = 87;
export const DURACAO_CARTA = 5;

const hash = (txt) => {
  let h = 2166136261;
  for (const c of String(txt)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const sorteio = (txt) => hash(txt) / 4294967296;

export function sortearCartas(semente, a, b) {
  const pega = (t) => IDS_CARTAS[hash(`${semente}:${a}:${b}:${t}:carta`) % IDS_CARTAS.length];
  return { [a]: pega(a), [b]: pega(b) };
}

export function rolarDado(semente, a, b, emCampo) {
  const max = Math.min(6, emCampo === 5 ? 4 : 6);
  return 1 + (hash(`${semente}:${a}:${b}:dado`) % max);
}

// Cartas que o time ainda pode usar, até o minuto "ate" (tudo vem dos lances: refazer o jogo não bagunça nada)
export function cartasDisponiveis(g, t, ate = 999) {
  if (!g.cartas) return [];
  const outro = t === g.a ? g.b : g.a;
  const lances = (g.lances || []).filter((l) => l.tipo === 'carta' && l.min <= ate);
  const usou = (x) => lances.filter((l) => l.t === x);
  const roubouDe = (x) => usou(x).find((l) => l.carta === 'roubar');
  const lista = [];
  const minha = g.cartas[t];
  const roubada = roubouDe(outro);
  if (!roubada && !usou(t).some((l) => l.carta === minha)) lista.push(minha);
  const roubei = roubouDe(t);
  if (roubei && roubei.levou && !usou(t).some((l) => l.carta === roubei.levou && l.min >= roubei.min && l !== roubei)) lista.push(roubei.levou);
  return lista;
}

// Gol vale quanto? (gol dobro de carta ou minutos finais)
export function valorDoGol(lances, t, min, kings) {
  if (!kings) return 1;
  if (min >= MIN_DOBRO_FINAL) return 2;
  const ativa = lances.some((l) => l.tipo === 'carta' && l.carta === 'dobro' && l.t === t && min >= l.min && min <= l.min + DURACAO_CARTA);
  return ativa ? 2 : 1;
}

// Efeito de "fora por 5 min" num bloco de minutos [de, ate]
export function expulsaoAtiva(lances, t, de, ate) {
  return lances.some((l) => l.tipo === 'carta' && l.carta === 'expulsao' && l.t === t && l.min <= ate && l.min + DURACAO_CARTA >= de);
}

// Lances novos quando um time usa uma carta no minuto "min". Devolve null se não pode usar.
// F = forças dos dois times (do motor do campeonato).
export function lancesDaCarta(g, t, carta, min, F, semente) {
  const disp = cartasDisponiveis(g, t, min);
  if (!disp.includes(carta)) return null;
  const outro = t === g.a ? g.b : g.a;
  const base = (g.lances || []).filter((l) => l.min <= min);
  const linha = (x) => F[x].elenco.filter((e) => e.vaga !== 'GOL').sort((p, q) => q.n - p.n);
  const lance = { t, min, tipo: 'carta', carta };
  if (carta === 'var') {
    const k = [...base].map((l, i) => ({ l, i })).reverse().find(({ l }) => l.tipo === 'gol' && l.t === outro);
    if (!k) return null;
    const nova = base.map((l, i) => (i === k.i ? { ...l, tipo: 'anulado' } : l));
    return [...nova, { ...lance, nome: k.l.nome }];
  }
  if (carta === 'roubar') {
    const deles = cartasDisponiveis(g, outro, min).find((c) => c !== 'roubar') || cartasDisponiveis(g, outro, min)[0];
    if (!deles) return null;
    return [...base, { ...lance, levou: deles }];
  }
  if (carta === 'expulsao') {
    const alvo = linha(outro)[0];
    return [...base, { ...lance, nome: alvo ? alvo.nome : '' }];
  }
  if (carta === 'penalti') {
    const batedor = F[t].elenco.find((e) => e.id === F[t].cobrador && e.vaga !== 'GOL') || linha(t)[0] || { nome: '?', n: 75 };
    const gk = F[outro].elenco.find((e) => e.vaga === 'GOL') || { nome: 'o goleiro', n: 70 };
    const chance = 0.78 + (batedor.n - gk.n) / 200;
    const gol = sorteio(`${semente}:${t}:${min}:pen`) < chance;
    const res = gol
      ? { t, nome: batedor.nome, min, tipo: 'gol', como: 'pênalti (carta)', vale: valorDoGol(base, t, min, true) }
      : { t, nome: batedor.nome, min, tipo: 'defesa', gk: gk.nome, como: 'pênalti (carta)' };
    return [...base, { ...lance, nome: batedor.nome }, res];
  }
  return [...base, lance];
}

// ===== Shootout (1 contra 1 saindo do meio-campo) =====
export const ATAQUE = { driblar: 'Driblar o goleiro', chutar: 'Chutar de longe', cavadinha: 'Cavadinha' };
export const DEFESA = { sair: 'Sair do gol', esperar: 'Esperar', fechar: 'Fechar o ângulo' };
const P_GOL = {
  driblar: { sair: 0.38, esperar: 0.78, fechar: 0.6 },
  chutar: { sair: 0.82, esperar: 0.42, fechar: 0.5 },
  cavadinha: { sair: 0.86, esperar: 0.28, fechar: 0.45 },
};
export function chanceShootout(ataque, defesa, batedor, goleiro) {
  const p = P_GOL[ataque][defesa] + (batedor.n - goleiro.n) / 160;
  return Math.min(0.95, Math.max(0.08, p));
}

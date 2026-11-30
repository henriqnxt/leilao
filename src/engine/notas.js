// Nota de cada jogador na partida (4 a 10), craque do jogo e prêmios do campeonato.
import { jogador } from '../data/jogadores.js';
import { vagasDa } from './formations.js';

const hash = (txt) => {
  let h = 2166136261;
  for (const c of String(txt)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};

export function notasDoJogo(s, g) {
  if (!g || g.folga || !g.lances) return [];
  const lista = [];
  [g.a, g.b].forEach((t) => {
    const time = s.times[t];
    if (!time) return;
    const outro = t === g.a ? g.b : g.a;
    const pos = vagasDa(s.config.emCampo, time.formacao);
    const meus = t === g.a ? g.ga : g.gb;
    const deles = t === g.a ? g.gb : g.ga;
    const res = meus > deles || g.vence === t ? 0.45 : meus < deles ? -0.35 : 0.05;
    time.vagas.forEach((id, k) => {
      const j = jogador(id);
      if (!j) return;
      const doJ = (tipo) => g.lances.filter((l) => l.tipo === tipo && l.t === t && l.nome === j.nome);
      let n = 6.1 + (j.nota - 78) / 22 + res + (hash(`${g.a}${g.b}${id}`) - 0.5) * 0.6;
      n += doJ('gol').reduce((x, l) => x + 1.05 * (l.vale || 1), 0);
      n += (doJ('defesa').length + doJ('trave').length + doJ('fora').length) * 0.12;
      n -= doJ('amarelo').length * 0.35 + doJ('vermelho').length * 1.6;
      if (pos[k] === 'GOL') {
        n += g.lances.filter((l) => l.tipo === 'defesa' && l.t === outro).length * 0.32;
        n -= deles * 0.35;
        if (!deles) n += 0.6;
      } else if (['ZAG', 'LE', 'LD', 'VOL'].includes(pos[k]) && !deles) n += 0.35;
      lista.push({ t, id, nome: j.nome, vaga: pos[k], nota: Math.round(Math.max(4, Math.min(10, n)) * 10) / 10 });
    });
  });
  return lista;
}

export function craqueDoJogo(s, g) {
  const l = notasDoJogo(s, g);
  return l.length ? l.reduce((a, b) => (b.nota > a.nota ? b : a)) : null;
}

// Prêmios do campeonato: artilheiro, melhor goleiro e craque (média das notas)
export function premios(s) {
  if (!s.camp) return null;
  const jogos = s.camp.passos.flatMap((p) => p.jogos).filter((g) => !g.folga && g.gols);
  if (!jogos.length) return null;
  const gols = {};
  jogos.forEach((g) => g.gols.forEach((x) => {
    const k = `${x.t}|${x.nome}`;
    gols[k] = (gols[k] || 0) + 1;
  }));
  const art = Object.entries(gols).sort((a, b) => b[1] - a[1])[0];
  const soma = {};
  jogos.forEach((g) => notasDoJogo(s, g).forEach((n) => {
    const k = `${n.t}|${n.nome}|${n.vaga === 'GOL' ? 'G' : 'L'}`;
    soma[k] = soma[k] || { t: n.t, nome: n.nome, gol: n.vaga === 'GOL', total: 0, j: 0 };
    soma[k].total += n.nota;
    soma[k].j += 1;
  }));
  const medias = Object.values(soma).map((x) => ({ ...x, media: Math.round((x.total / x.j) * 10) / 10 }));
  const melhor = (f) => medias.filter(f).sort((a, b) => b.media - a.media || b.j - a.j)[0] || null;
  return {
    artilheiro: art ? { t: art[0].split('|')[0], nome: art[0].split('|')[1], gols: art[1] } : null,
    goleiro: melhor((x) => x.gol),
    craque: melhor((x) => !x.gol),
  };
}

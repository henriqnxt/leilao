// Reações em tempo real e mercado de trocas entre técnicos.
import { escala, jogador } from '../data/jogadores.js';
import { vagasDa } from './formations.js';
import { rendimento } from './posicoes.js';

export const EMOJIS = ['🔥', '😂', '💸', '🤡', '😱', '👏', '🧠', '💀'];
const MAX_REACOES = 14;

export function reagir(s, de, e, agora) {
  if (!EMOJIS.includes(e) || !s.tecnicos.some((t) => t.id === de)) return s;
  const lista = s.reacoes || [];
  const ultima = [...lista].reverse().find((r) => r.de === de);
  if (ultima && agora - ultima.t < 600) return s; // sem flood
  const n = (lista.length ? lista[lista.length - 1].n : 0) + 1;
  return { ...s, reacoes: [...lista, { de, e, t: agora, n }].slice(-MAX_REACOES) };
}

// ===== Mercado de trocas (na tela de escalação) =====
const ehBot = (s, id) => !!(s.tecnicos.find((t) => t.id === id) || {}).bot;

function trocaValida(s, de, para, meu, deles) {
  const A = s.times[de];
  const B = s.times[para];
  if (!A || !B || de === para) return null;
  const ka = A.vagas.indexOf(meu);
  const kb = B.vagas.indexOf(deles);
  if (ka < 0 || kb < 0) return null;
  const pa = vagasDa(s.config.emCampo, A.formacao)[ka];
  const pb = vagasDa(s.config.emCampo, B.formacao)[kb];
  const jm = jogador(meu);
  const jd = jogador(deles);
  if (!jm || !jd || jm.base || jd.base) return null;
  // cada um entra na vaga do outro: precisa ser do mesmo setor
  if (rendimento(jd.pos, pa, s.config.emCampo) <= 0 || rendimento(jm.pos, pb, s.config.emCampo) <= 0) return null;
  return { ka, kb };
}

function aplicarTroca(s, p) {
  const v = trocaValida(s, p.de, p.para, p.meu, p.deles);
  if (!v) return null;
  const A = s.times[p.de];
  const B = s.times[p.para];
  const va = [...A.vagas];
  const vb = [...B.vagas];
  va[v.ka] = p.deles;
  vb[v.kb] = p.meu;
  const pagosA = { ...A.pagos };
  const pagosB = { ...B.pagos };
  pagosA[p.deles] = pagosB[p.deles] || 0;
  pagosB[p.meu] = pagosA[p.meu] || 0;
  delete pagosA[p.meu];
  delete pagosB[p.deles];
  return { ...s, times: { ...s.times, [p.de]: { ...A, vagas: va, pagos: pagosA }, [p.para]: { ...B, vagas: vb, pagos: pagosB } } };
}

// Bot aceita se ganha pelo menos um pouco na troca
const botAceita = (p) => escala(jogador(p.meu)) >= escala(jogador(p.deles)) + 1;

export function propor(s, de, para, meu, deles) {
  if (s.fase !== 'escalacao' || !trocaValida(s, de, para, meu, deles)) return s;
  const lista = (s.propostas || []).filter((p) => !(p.de === de && p.status === 'aberta' && p.para === para));
  const id = `${de}:${para}:${meu}:${deles}`;
  let p = { id, de, para, meu, deles, status: 'aberta' };
  let novo = s;
  if (ehBot(s, para)) {
    const ok = botAceita(p);
    const feito = ok ? aplicarTroca(s, p) : null;
    p = { ...p, status: feito ? 'aceita' : 'recusada' };
    if (feito) novo = feito;
  }
  return { ...novo, propostas: [...lista, p].slice(-30) };
}

export function responder(s, de, id, aceitar) {
  if (s.fase !== 'escalacao') return s;
  const p = (s.propostas || []).find((x) => x.id === id && x.status === 'aberta');
  if (!p) return s;
  // quem respondeu foi o destinatário; quem propôs pode cancelar
  if (de !== p.para && !(de === p.de && !aceitar)) return s;
  let novo = s;
  let status = aceitar ? 'aceita' : de === p.de ? 'cancelada' : 'recusada';
  if (aceitar) {
    const feito = aplicarTroca(s, p);
    if (feito) novo = feito;
    else status = 'invalida';
  }
  return { ...novo, propostas: (s.propostas || []).map((x) => (x.id === id ? { ...x, status } : x)) };
}

// Regras do leilão. Funções puras, rodadas pelo host.
import { escala, idsDoModo, jogador } from '../data/jogadores.js';
import { existe, formacaoPadrao, vagasDa } from './formations.js';
import { rendimento, SETOR } from './posicoes.js';
import { TATICA_PADRAO, valida } from './tatica.js';
import { valida as validaInstrucao } from './instrucoes.js';

export const CAIXA = 100; // todo técnico começa com R$ 100
export const TEMPO_INICIAL = 10000; // relógio começa em 10 s
export const TETO_LANCE = 5000; // cada lance soma 1 s, mas nunca passa de 5 s
export const INTRO = 2800; // apresentação do jogador antes de abrir os lances
export const PAUSA_VENDIDO = 5000; // depois do martelo, 5 s até o próximo
export const PAUSA_SEM_LANCE = 1500;

// Ritmo do leilão (o dono escolhe no lobby). Turbo deixa a partida bem mais curta.
export const RITMOS = {
  turbo: { nome: 'Turbo', intro: 1600, tempo: 6000, teto: 4000, vendido: 2600, semLance: 700, abandono: 3000, folga: 0.8 },
  normal: { nome: 'Normal', intro: 2200, tempo: 8000, teto: 5000, vendido: 3600, semLance: 1000, abandono: 4500, folga: 0.9 },
  classico: { nome: 'Clássico', intro: INTRO, tempo: TEMPO_INICIAL, teto: TETO_LANCE, vendido: PAUSA_VENDIDO, semLance: PAUSA_SEM_LANCE, abandono: null, folga: 1 },
};
export const ritmoDe = (s) => RITMOS[(s.config && s.config.ritmo) || 'normal'] || RITMOS.normal;

function embaralhar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const posicoesDo = (s, t) => vagasDa(s.config.emCampo, t.formacao);

// Melhor vaga livre para o jogador (maior rendimento). -1 se não cabe.
function melhorVaga(vagas, posicoes, pos) {
  let melhor = -1;
  let r = 0;
  vagas.forEach((v, k) => {
    if (v !== null) return;
    const f = rendimento(pos, posicoes[k], posicoes.length);
    if (f > r) {
      r = f;
      melhor = k;
    }
  });
  return melhor;
}

// Reposiciona os jogadores numa formação. null se alguém ficaria fora do próprio setor.
function reposicionar(vagasAtuais, posicoes) {
  let vagas = Array(posicoes.length).fill(null);
  const ids = vagasAtuais
    .filter((id) => id && !String(id).startsWith('base-'))
    .sort((x, y) => jogador(y).nota - jogador(x).nota);
  for (const id of ids) {
    const k = melhorVaga(vagas, posicoes, jogador(id).pos);
    if (k < 0) return null;
    vagas = [...vagas];
    vagas[k] = id;
  }
  return vagas;
}

export function formacaoCabe(s, idTecnico, formacao) {
  const t = s.times && s.times[idTecnico];
  if (!t || !existe(s.config.emCampo, formacao)) return false;
  return !!reposicionar(t.vagas, vagasDa(s.config.emCampo, formacao));
}

export function cabe(s, idTecnico, idJogador) {
  const t = s.times && s.times[idTecnico];
  const j = jogador(idJogador);
  if (!t || !j) return false;
  return melhorVaga(t.vagas, posicoesDo(s, t), j.pos) >= 0;
}

// ===== Lote duplo: dois jogadores pelo preço de um =====
export const segundoDo = (L) => (L && L.duplas ? L.duplas[L.i] || null : null);

// Cabe o lote inteiro (os dois, se for duplo) no time?
export function cabeLote(s, idTecnico) {
  const L = s.leilao;
  const id = L.fila[L.i];
  if (!cabe(s, idTecnico, id)) return false;
  const id2 = segundoDo(L);
  if (!id2) return true;
  const t = s.times[idTecnico];
  const posicoes = posicoesDo(s, t);
  const vagas = colocar(t.vagas, posicoes, id);
  return melhorVaga(vagas, posicoes, jogador(id2).pos) >= 0;
}

// Teto do lance: sobra R$ 1 para cada vaga que ainda vai faltar depois deste lote
export function maximoLote(s, idTecnico) {
  const t = s.times[idTecnico];
  const leva = segundoDo(s.leilao) ? 2 : 1;
  const livres = t.vagas.filter((v) => v === null).length;
  return Math.max(0, t.caixa - Math.max(0, livres - leva));
}

function colocar(vagas, posicoes, id) {
  const j = jogador(id);
  let i = melhorVaga(vagas, posicoes, j.pos);
  if (i < 0) i = vagas.findIndex((v) => v === null);
  if (i < 0) return vagas;
  const novo = [...vagas];
  novo[i] = id;
  return novo;
}

function lote(L, i, agora) {
  const R = L.ritmo || RITMOS.classico;
  return { ...L, i, lance: 0, lider: null, passaram: [], inicio: agora + R.intro, fim: agora + R.intro + R.tempo, batido: null, proximoEm: null };
}

// Quantos jogadores entram no leilão desta partida, por setor.
// Muda com o número de técnicos e o tamanho do time: sobra ~50% a mais que as vagas,
// então craques nem sempre aparecem.
const VAGAS_SETOR = { 11: { GOL: 1, DEF: 4, MEI: 3, ATA: 3 }, 5: { GOL: 1, DEF: 2, MEI: 1, ATA: 1 } };
export const FOLGA = 1.5;
// Sobra por setor: pouca sobra de defensor, mais sobra de meia e atacante (os mais disputados).
const FOLGA_SETOR = { GOL: 1.2, DEF: 1.05, MEI: 1.4, ATA: 1.5 };

// sobra extra pela folga do ritmo (turbo traz menos sobra), mas nunca abaixo das vagas + 1
const quantos = (nTecnicos, k, setor, folga) => Math.max(nTecnicos * k + 1, Math.ceil(nTecnicos * k * (1 + (FOLGA_SETOR[setor] - 1) * folga)) + 1);

export function tamanhoDoPote(nTecnicos, emCampo, ritmo = 'normal') {
  const v = VAGAS_SETOR[emCampo] || VAGAS_SETOR[11];
  const f = (RITMOS[ritmo] || RITMOS.normal).folga;
  return Object.entries(v).reduce((a, [setor, k]) => a + quantos(nTecnicos, k, setor, f), 0);
}

function sortearPote(modo, nTecnicos, emCampo, recentes = [], folga = 1) {
  const v = VAGAS_SETOR[emCampo] || VAGAS_SETOR[11];
  // quem saiu na partida anterior da sala vai pro fim da fila do sorteio: cada partida é diferente
  const ja = new Set(recentes);
  const mist = embaralhar(idsDoModo(modo));
  const todos = [...mist.filter((id) => !ja.has(id)), ...mist.filter((id) => ja.has(id))];
  const pote = [];
  Object.entries(v).forEach(([setor, k]) => {
    const quer = quantos(nTecnicos, k, setor, folga);
    pote.push(...todos.filter((id) => SETOR[jogador(id).pos] === setor).slice(0, quer));
  });
  return embaralhar(pote);
}

export function iniciarLeilao(s, agora) {
  const { emCampo, modo } = s.config;
  const formacao = formacaoPadrao(emCampo);
  const times = {};
  s.tecnicos.forEach((t) => {
    times[t.id] = { caixa: CAIXA, formacao, vagas: Array(emCampo).fill(null), pagos: {} };
  });
  const R = ritmoDe(s);
  if (s.config.tipo === 'draft') return iniciarDraft(s, times, agora);
  const fila = sortearPote(modo, s.tecnicos.length, emCampo, s.recentes && s.recentes.modo === modo ? s.recentes.ids : [], R.folga);
  // surpresas: carta misteriosa (nome escondido até o martelo) e lote duplo (2 pelo preço de 1)
  const misterio = [];
  const duplas = {};
  const fora = embaralhar(idsDoModo(modo).filter((id) => !fila.includes(id)));
  fila.forEach((id, i) => {
    if (i < 2) return;
    const x = Math.random();
    if (x < 0.1) misterio.push(i);
    else if (x < 0.17 && fora.length) duplas[i] = fora.pop();
  });
  return { ...s, fase: 'leilao', times, recentes: { modo, ids: fila }, leilao: lote({ fila, ritmo: R, misterio, duplas }, 0, agora) };
}

// ===== Draft: sem dinheiro, cada um escolhe na sua vez (ordem em cobrinha) =====
export const TEMPO_DRAFT = 15000;
function iniciarDraft(s, times, agora) {
  const { emCampo, modo } = s.config;
  const fila = sortearPote(modo, s.tecnicos.length, emCampo, s.recentes && s.recentes.modo === modo ? s.recentes.ids : [], 1);
  const ordem = embaralhar(s.tecnicos.map((t) => t.id));
  const L = { draft: true, fila, ordem, pick: 0, escolhidos: [], inicioVez: agora, fim: agora + TEMPO_DRAFT, i: 0, lance: 0, lider: null, passaram: [], batido: null };
  return pularCheios({ ...s, fase: 'leilao', times, recentes: { modo, ids: fila }, leilao: L }, agora);
}

export function vezDoDraft(L) {
  const n = L.ordem.length;
  const r = Math.floor(L.pick / n);
  const k = L.pick % n;
  return L.ordem[r % 2 === 0 ? k : n - 1 - k];
}

export const disponiveisDraft = (s) => s.leilao.fila.filter((id) => !s.leilao.escolhidos.includes(id));

function melhorEscolha(s, tid) {
  const t = s.times[tid];
  const posicoes = posicoesDo(s, t);
  let melhor = null;
  let nota = -1;
  disponiveisDraft(s).forEach((id) => {
    const j = jogador(id);
    const k = melhorVaga(t.vagas, posicoes, j.pos);
    if (k < 0) return;
    const v = escala(j) * rendimento(j.pos, posicoes[k], posicoes.length) + (sorte(`${tid}:${id}:d`) - 0.5) * 4;
    if (v > nota) {
      nota = v;
      melhor = id;
    }
  });
  return melhor;
}

// pula quem já fechou o time; encerra quando todo mundo fechou ou acabou o pote
function pularCheios(s, agora) {
  let L = s.leilao;
  const cheio = (tid) => !s.times[tid].vagas.includes(null);
  for (let k = 0; k < L.ordem.length * 2 && cheio(vezDoDraft(L)); k += 1) L = { ...L, pick: L.pick + 1 };
  const todos = L.ordem.every(cheio);
  const s2 = { ...s, leilao: { ...L, inicioVez: agora, fim: agora + TEMPO_DRAFT } };
  if (todos || !L.ordem.some((tid) => !cheio(tid) && melhorEscolha(s2, tid))) return encerrar(s2);
  return s2;
}

export function escolherDraft(s, tid, id, agora) {
  const L = s.leilao;
  if (!L || !L.draft || s.fase !== 'leilao' || vezDoDraft(L) !== tid) return s;
  if (!disponiveisDraft(s).includes(id) || !cabe(s, tid, id)) return s;
  const t = s.times[tid];
  const vagas = colocar(t.vagas, posicoesDo(s, t), id);
  const times = { ...s.times, [tid]: { ...t, vagas, pagos: { ...t.pagos, [id]: 0 } } };
  const novoL = { ...L, escolhidos: [...L.escolhidos, id], pick: L.pick + 1, ultimo: { tid, id, quando: agora } };
  return pularCheios({ ...s, times, leilao: novoL }, agora);
}

function avancarDraft(s, agora) {
  const L = s.leilao;
  const tid = vezDoDraft(L);
  const ehBot = (s.tecnicos.find((t) => t.id === tid) || {}).bot;
  if (agora >= L.fim || (ehBot && agora >= L.inicioVez + 1400)) {
    const id = melhorEscolha(s, tid);
    if (!id) return pularCheios({ ...s, leilao: { ...L, pick: L.pick + 1 } }, agora);
    return escolherDraft(s, tid, id, agora);
  }
  return s;
}

// ===== Bots =====
// Cada bot decide um preço máximo por jogador (com um pouco de sorte) e vai cobrindo até lá.
// Com stats ocultas o bot "lembra" da temporada com erro, como uma pessoa.
function sorte(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

function precoMaximo(s, botId, id) {
  const t = s.times[botId];
  const j = jogador(id);
  const livres = t.vagas.filter((v) => v === null).length;
  if (!livres) return 0;
  const lembra = escala(j) + (s.config.stats ? 0 : Math.round((sorte(`${botId}:${id}:m`) - 0.5) * 12));
  const posicoes = vagasDa(s.config.emCampo, t.formacao);
  let melhor = 0;
  t.vagas.forEach((v, k) => {
    if (v === null) melhor = Math.max(melhor, rendimento(j.pos, posicoes[k], posicoes.length));
  });
  const nota = lembra * melhor;
  const media = t.caixa / livres;
  const mult = nota >= 92 ? 2.6 : nota >= 88 ? 1.9 : nota >= 84 ? 1.35 : nota >= 79 ? 0.95 : nota >= 74 ? 0.55 : 0.25;
  const humor = 0.75 + sorte(`${botId}:${id}:h`) * 0.5;
  const reserva = livres - 1; // guarda R$ 1 para cada vaga que ainda falta
  return Math.max(0, Math.min(t.caixa - reserva, Math.round(media * mult * humor)));
}

export function botsAgem(s, agora) {
  if (!s || s.fase !== 'leilao' || s.leilao.draft) return s;
  const L = s.leilao;
  if (L.batido || agora < L.inicio) return s;
  const id = L.fila[L.i];
  const resta = L.fim - agora;
  let novo = s;
  for (const tec of s.tecnicos) {
    if (!tec.bot) continue;
    const L2 = novo.leilao;
    if (L2.lider === tec.id || L2.passaram.includes(tec.id)) continue;
    if (!cabeLote(novo, tec.id)) {
      novo = reduzirLeilao(novo, { tipo: 'passar', de: tec.id, agora });
      continue;
    }
    const id2 = segundoDo(L2);
    // na carta misteriosa o bot chuta pela posição (paga menos)
    const misterioso = (L2.misterio || []).includes(L2.i);
    let teto = precoMaximo(novo, tec.id, id) + (id2 ? Math.round(precoMaximo(novo, tec.id, id2) * 0.6) : 0);
    if (misterioso) teto = Math.round(teto * (0.55 + sorte(`${tec.id}:${id}:x`) * 0.6));
    teto = Math.min(teto, maximoLote(novo, tec.id));
    if (L2.lance + 1 > teto) {
      novo = reduzirLeilao(novo, { tipo: 'passar', de: tec.id, agora });
      continue;
    }
    // age com calma: mais provável quando o relógio aperta
    const R = L2.ritmo || RITMOS.classico;
    const chance = !L2.lider ? 0.3 : resta < 2500 ? 0.5 : resta < R.teto ? 0.18 : 0.06;
    if (Math.random() < chance) {
      const pulo = Math.random() < 0.25 ? 5 : 1;
      novo = reduzirLeilao(novo, { tipo: 'lance', de: tec.id, valor: Math.min(teto, L2.lance + pulo), agora });
      break; // um lance por vez
    }
  }
  return novo;
}

// Teto de lance: precisa sobrar R$ 1 para cada vaga que ainda falta preencher.
export function lanceMaximo(t) {
  const livres = t.vagas.filter((v) => v === null).length;
  return Math.max(0, t.caixa - Math.max(0, livres - 1));
}

// Fim do leilão: quem ficou com vaga aberta completa com jogadores reais que sobraram
// (sorteados entre os que ninguém comprou), pagando R$ 1 cada.
function encerrar(s) {
  const vendidos = new Set(Object.values(s.times).flatMap((t) => t.vagas.filter(Boolean)));
  const sobra = embaralhar(s.leilao.fila.filter((id) => !vendidos.has(id)));
  const resto = embaralhar(idsDoModo(s.config.modo).filter((id) => !vendidos.has(id) && !sobra.includes(id)));
  // em sala muito cheia, se faltar alguém do modo, vem de outra competição (sempre jogador real)
  const outros = embaralhar(['br', 'eu', 'wc', 'lib', 'ucl'].filter((m) => m !== s.config.modo).flatMap((m) => idsDoModo(m)));
  // sem repetir ninguém (nos modos misturados o mesmo jogador aparece em mais de uma lista)
  const livres = [...new Set([...sobra, ...resto, ...outros])].filter((id) => !vendidos.has(id));
  const times = {};
  Object.entries(s.times).forEach(([id, t]) => {
    const posicoes = posicoesDo(s, t);
    let caixa = t.caixa;
    const pagos = { ...t.pagos };
    const completados = {};
    const vagas = t.vagas.map((v, k) => {
      if (v) return v;
      const i = livres.findIndex((pid) => rendimento(jogador(pid).pos, posicoes[k], posicoes.length) >= 0.99);
      const j = i >= 0 ? i : livres.findIndex((pid) => rendimento(jogador(pid).pos, posicoes[k], posicoes.length) > 0);
      if (j < 0) return `base-${posicoes[k]}`;
      const [pid] = livres.splice(j, 1);
      const preco = s.leilao.draft ? 0 : Math.min(1, caixa);
      caixa -= preco;
      pagos[pid] = preco;
      completados[pid] = true;
      return pid;
    });
    times[id] = { ...t, vagas, caixa, pagos, completados };
  });
  // banco de reservas: 3 (ou 2 no 5 em campo) que ninguém comprou, de graça
  const nBanco = s.config.emCampo === 5 ? 2 : 3;
  const setores = ['DEF', 'MEI', 'ATA'];
  Object.keys(times).forEach((id) => {
    const banco = [];
    for (let k = 0; k < nBanco; k += 1) {
      const quer = setores[k % setores.length];
      let i = livres.findIndex((pid) => SETOR[jogador(pid).pos] === quer);
      if (i < 0) i = livres.findIndex((pid) => SETOR[jogador(pid).pos] !== 'GOL');
      if (i >= 0) banco.push(livres.splice(i, 1)[0]);
    }
    times[id] = { ...times[id], banco };
  });
  return { ...s, fase: 'escalacao', times, leilao: { ...s.leilao, lance: 0, lider: null, fim: null, batido: null, proximoEm: null } };
}

// Quem ainda pode dar lance neste jogador.
function interessados(s) {
  const L = s.leilao;
  const id = L.fila[L.i];
  return Object.entries(s.times).filter(
    ([tid]) => tid !== L.lider && !L.passaram.includes(tid) && maximoLote(s, tid) > L.lance && cabeLote(s, tid) && id,
  );
}

function proximoLote(s, agora) {
  const L = s.leilao;
  let i = L.i + 1;
  // pula jogadores que ninguém consegue encaixar
  while (i < L.fila.length) {
    const id = L.fila[i];
    if (Object.keys(s.times).some((tid) => s.times[tid].caixa >= 1 && cabe(s, tid, id))) break;
    i += 1;
  }
  if (i >= L.fila.length) return encerrar(s);
  return { ...s, leilao: lote(L, i, agora) };
}

// O host chama várias vezes por segundo. Devolve o mesmo objeto se nada mudou.
export function avancar(s, agora) {
  if (!s || s.fase !== 'leilao') return s;
  const L = s.leilao;
  if (L.draft) return avancarDraft(s, agora);

  if (L.batido) return agora >= L.proximoEm ? proximoLote(s, agora) : s;
  if (agora < L.inicio) return s;
  const R = L.ritmo || RITMOS.classico;
  // ninguém deu lance logo de cara: o jogador sai sem dono (no turbo/normal)
  const abandonado = !L.lider && R.abandono && agora >= L.inicio + R.abandono;
  if (!abandonado && agora < L.fim && interessados(s).length > 0) return s;

  const id = L.fila[L.i];
  if (!L.lider) {
    return { ...s, leilao: { ...L, batido: { id, por: null, valor: 0 }, proximoEm: agora + R.semLance } };
  }
  const t = s.times[L.lider];
  const id2 = segundoDo(L);
  let vagas = colocar(t.vagas, posicoesDo(s, t), id);
  if (id2) vagas = colocar(vagas, posicoesDo(s, t), id2);
  const pagos = { ...t.pagos, [id]: L.lance, ...(id2 ? { [id2]: 0 } : {}) };
  const times = { ...s.times, [L.lider]: { ...t, caixa: t.caixa - L.lance, vagas, pagos } };
  return { ...s, times, leilao: { ...L, batido: { id, por: L.lider, valor: L.lance }, proximoEm: agora + R.vendido } };
}

export function reduzirLeilao(s, a) {
  if (s.fase !== 'leilao' && s.fase !== 'escalacao' && s.fase !== 'campeonato') return s;
  if (s.fase === 'campeonato' && !['formacao', 'tatica', 'instrucao', 'mover', 'substituir', 'capitao', 'cobrador'].includes(a.tipo)) return s;
  const t = s.times && s.times[a.de];
  if (!t) return s;
  const { emCampo } = s.config;

  switch (a.tipo) {
    case 'lance': {
      const L = s.leilao;
      const valor = Math.floor(Number(a.valor));
      if (s.fase !== 'leilao' || L.batido || a.de === L.lider || a.agora < L.inicio) return s;
      if (L.passaram.includes(a.de)) return s;
      if (!Number.isFinite(valor) || valor <= L.lance || valor > maximoLote(s, a.de)) return s;
      if (!cabeLote(s, a.de)) return s;
      // +1 s por lance, sem passar de 5 s (e sem tirar tempo de ninguém)
      const resta = Math.max(0, L.fim - a.agora);
      const teto = (L.ritmo || RITMOS.classico).teto;
      const novoResta = Math.max(resta, Math.min(resta + 1000, teto));
      return { ...s, leilao: { ...L, lance: valor, lider: a.de, fim: a.agora + novoResta } };
    }

    case 'passar': {
      const L = s.leilao;
      if (s.fase !== 'leilao' || L.batido || a.de === L.lider || L.passaram.includes(a.de)) return s;
      return { ...s, leilao: { ...L, passaram: [...L.passaram, a.de] } };
    }

    case 'formacao': {
      if (!existe(emCampo, a.formacao) || a.formacao === t.formacao) return s;
      const posicoes = vagasDa(emCampo, a.formacao);
      let vagas = reposicionar(t.vagas, posicoes);
      if (!vagas) return s; // alguém ficaria fora do setor: não troca
      if (s.fase !== 'leilao') vagas = vagas.map((v, k) => v || `base-${posicoes[k]}`);
      return { ...s, times: { ...s.times, [a.de]: { ...t, formacao: a.formacao, vagas } } };
    }

    case 'tatica': {
      const nova = { ...(t.tatica || TATICA_PADRAO), ...(a.tatica || {}) };
      if (!valida(nova)) return s;
      return { ...s, times: { ...s.times, [a.de]: { ...t, tatica: nova } } };
    }

    case 'instrucao': {
      const posicoes = vagasDa(emCampo, t.formacao);
      const k = a.vaga;
      if (!Number.isInteger(k) || k < 0 || k >= posicoes.length || !validaInstrucao(posicoes[k], a.valor)) return s;
      return { ...s, times: { ...s.times, [a.de]: { ...t, instrucoes: { ...(t.instrucoes || {}), [k]: a.valor } } } };
    }

    // troca um titular por alguém do banco (mesmo setor). No jogo ao vivo, até 3 por partida.
    case 'substituir': {
      const banco = t.banco || [];
      const { vaga, reserva } = a;
      if (!Number.isInteger(vaga) || vaga < 0 || vaga >= t.vagas.length || !Number.isInteger(reserva) || reserva < 0 || reserva >= banco.length) return s;
      const posicoes = vagasDa(emCampo, t.formacao);
      const entra = jogador(banco[reserva]);
      if (!entra || rendimento(entra.pos, posicoes[vaga], posicoes.length) <= 0) return s;
      if (a.limite != null && (t.subs || 0) >= a.limite) return s;
      const vagas = [...t.vagas];
      const nb = [...banco];
      [vagas[vaga], nb[reserva]] = [nb[reserva], vagas[vaga]];
      const extra = { capitao: t.capitao === nb[reserva] ? vagas[vaga] : t.capitao, cobrador: t.cobrador === nb[reserva] ? vagas[vaga] : t.cobrador };
      return { ...s, times: { ...s.times, [a.de]: { ...t, vagas, banco: nb, ...extra, subs: a.limite != null ? (t.subs || 0) + 1 : t.subs } } };
    }

    case 'capitao':
    case 'cobrador': {
      if (!t.vagas.includes(a.id) || String(a.id).startsWith('base-')) return s;
      return { ...s, times: { ...s.times, [a.de]: { ...t, [a.tipo]: a.id } } };
    }

    case 'mover': {
      const { origem, destino } = a;
      const ok = (n) => Number.isInteger(n) && n >= 0 && n < t.vagas.length;
      if (!ok(origem) || !ok(destino) || origem === destino) return s;
      const posicoes = vagasDa(emCampo, t.formacao);
      const vagas = [...t.vagas];
      [vagas[origem], vagas[destino]] = [vagas[destino], vagas[origem]];
      // ninguém sai do próprio setor
      const valido = [origem, destino].every((k) => !vagas[k] || rendimento(jogador(vagas[k]).pos, posicoes[k], posicoes.length) > 0);
      if (!valido) return s;
      return { ...s, times: { ...s.times, [a.de]: { ...t, vagas } } };
    }

    default:
      return s;
  }
}

// Quando o host muda, os horários passam para o relógio do novo host.
export function ajustarRelogio(s, desvio) {
  if (!s || !s.leilao || !desvio) return s;
  const L = s.leilao;
  const mover = (v) => (v == null ? null : v + desvio);
  return { ...s, leilao: { ...L, inicio: mover(L.inicio), fim: mover(L.fim), proximoEm: mover(L.proximoEm), inicioVez: mover(L.inicioVez) } };
}

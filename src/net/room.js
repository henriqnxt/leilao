// Conexão da sala: um canal do Supabase Realtime por sala.
//  - Broadcast "acao":   quem não é host manda o que quer fazer (entrar, lance, tática...).
//  - Broadcast "estado": o host manda o estado completo da sala.
//  - Presence:           quem está online agora.
// O host também roda o relógio do leilão (4 vezes por segundo).
// O host também reenvia o estado a cada 2 s. Se ele ficar mudo, o próximo da lista assume.

import { novaSala, reduzir } from '../engine/state.js';
import { ajustarRelogio, avancar, botsAgem } from '../engine/auction.js';
import { publico } from '../engine/campeonato.js';

const BATIDA = 2000; // host reenvia o estado
const SILENCIO_HOST = 6000; // tempo mudo até alguém assumir
const DEGRAU = 3000; // cada posição na fila espera um pouco mais
const ESPERA_SALA = 8000; // sem resposta: sala vazia
const VALIDADE = 6 * 60 * 60 * 1000; // estado salvo no aparelho vale 6 h

function maisNovo(a, b) {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch;
  if (a.v !== b.v) return a.v > b.v;
  return a.hostId < b.hostId; // desempate fixo se dois assumirem juntos
}

function carregar(chave) {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave));
    // só aceita estado da versão atual do jogo (com modo de jogo)
    if (salvo && Date.now() - salvo.t < VALIDADE && salvo.estado && salvo.estado.config && salvo.estado.config.modo) return salvo.estado;
  } catch {
    /* sem estado salvo */
  }
  return null;
}

function salvar(chave, estado) {
  try {
    if (estado) localStorage.setItem(chave, JSON.stringify({ t: Date.now(), estado }));
    else localStorage.removeItem(chave);
  } catch {
    /* armazenamento cheio ou bloqueado: segue sem salvar */
  }
}

export function conectarSala({ cliente, codigo, eu, criar, aoMudar }) {
  const chave = `leilao:sala:${codigo}`;

  let estado = criar ? novaSala(codigo, eu) : carregar(chave);
  let online = [];
  let conexao = 'conectando'; // conectando | ok | reconectando
  let vazia = false;
  let removido = false;
  let fechado = false;
  let jaEstive = !!estado && estado.tecnicos.some((t) => t.id === eu.id);

  let inicio = Date.now();
  let ultimoHost = Date.now();
  let ultimoTick = Date.now();
  let ultimaBatida = 0;
  let desvio = 0; // meu relógio menos o relógio do host (para mostrar a contagem certa)

  let canal = null;
  let ultimoStatus = 'nenhum';
  let refazendo = null;

  const souHost = () => !!estado && estado.hostId === eu.id;
  const estouDentro = () => !!estado && estado.tecnicos.some((t) => t.id === eu.id);

  function avisar() {
    if (fechado) return;
    salvar(chave, estado);
    aoMudar({ estado, online, conexao, vazia, removido, desvio: souHost() ? 0 : desvio, souHost: souHost() });
  }

  function publicar() {
    if (conexao !== 'ok' || !estado) return;
    ultimaBatida = Date.now();
    canal.send({ type: 'broadcast', event: 'estado', payload: { ...publico(estado), _t: Date.now() } });
  }

  function pedirEntrada() {
    if (conexao !== 'ok') return;
    canal.send({ type: 'broadcast', event: 'acao', payload: { tipo: 'entrar', de: eu.id, nome: eu.nome } });
  }

  // Só o host chama: aplica a mudança, numera e espalha.
  function gravar(proximo) {
    if (proximo === estado) return false;
    estado = { ...proximo, v: estado.v + 1 };
    ultimoHost = Date.now();
    publicar();
    avisar();
    return true;
  }

  function conferirVaga() {
    if (estouDentro()) {
      jaEstive = true;
      removido = false;
    } else if (jaEstive) {
      removido = true;
    }
  }

  function assumir() {
    estado = { ...ajustarRelogio(estado, desvio), hostId: eu.id, epoch: estado.epoch + 1, v: estado.v + 1 };
    desvio = 0;
    ultimoHost = Date.now();
    publicar();
    avisar();
  }

  // Mostra na tela o motivo de não conectar (para dar pra ver no celular, sem console)
  function diagnostico(txt) {
    try {
      let el = document.getElementById('diag-rede');
      if (!txt) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('div');
        el.id = 'diag-rede';
        el.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;padding:8px 10px;border-radius:8px;background:#000c;color:#ffd76a;font:12px/1.35 monospace;word-break:break-word;pointer-events:none';
        document.body.appendChild(el);
      }
      const sock = cliente.realtime && cliente.realtime.connectionState ? cliente.realtime.connectionState() : '?';
      el.textContent = `Rede: ${txt} · socket: ${sock}`;
    } catch {
      /* sem DOM */
    }
  }

  // Derruba o canal com problema e abre outro (o realtime-js às vezes fica preso sem voltar sozinho)
  function refazer() {
    if (refazendo || fechado) return;
    refazendo = setTimeout(() => {
      refazendo = null;
      if (fechado || conexao === 'ok') return;
      const velho = canal;
      canal = null; // o "CLOSED" do canal velho não conta mais
      try {
        cliente.removeChannel(velho);
      } catch {
        /* já tinha caído */
      }
      montarCanal();
    }, 4000);
  }

  function montarCanal() {
    const esse = cliente.channel(`sala:${codigo}`, {
      config: { broadcast: { self: false }, presence: { key: eu.id } },
    });
    canal = esse;
    const canalAtual = esse;
    setTimeout(() => {
      if (!fechado && canal === canalAtual && conexao !== 'ok') {
        diagnostico(`sem resposta da sala em 10 s (último status: ${ultimoStatus})`);
        refazer();
      }
    }, 10000);
    esse.on('broadcast', { event: 'estado' }, ({ payload }) => {
      if (fechado || !payload || payload.codigo !== codigo) return;
      const { _t, ...novo } = payload;
      if (!estado || maisNovo(novo, estado)) {
        estado = novo;
        if (_t) desvio = Date.now() - _t;
        vazia = false;
        ultimoHost = Date.now();
        conferirVaga();
        avisar();
      } else if (souHost() && novo.hostId !== eu.id) {
        publicar(); // alguém está com estado velho achando que é host: corrige
      } else if (novo.hostId === estado.hostId) {
        ultimoHost = Date.now();
      }
    });

    esse.on('broadcast', { event: 'acao' }, ({ payload: acao }) => {
      if (fechado || !souHost() || !acao) return;
      const mudou = gravar(reduzir(estado, { ...acao, agora: Date.now() }));
      if (!mudou && acao.tipo === 'entrar') publicar(); // quem voltou precisa receber o estado
    });

    esse.on('presence', { event: 'sync' }, () => {
      if (fechado) return;
      online = Object.keys(esse.presenceState());
      avisar();
    });

    esse.on('presence', { event: 'join' }, () => {
      if (!fechado && souHost()) publicar();
    });

    esse.subscribe((status, err) => {
      if (fechado || esse !== canal) return;
      ultimoStatus = status;
      if (status === 'SUBSCRIBED') {
        diagnostico(null);
        conexao = 'ok';
        inicio = Date.now();
        ultimoHost = Date.now();
        esse.track({ nome: eu.nome });
        if (souHost()) publicar();
        else pedirEntrada();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        conexao = 'reconectando';
        diagnostico(`${status}${err && err.message ? ` — ${err.message}` : ''}`);
        refazer();
      }
      avisar();
    });
  }

  montarCanal();

  const relogio = setInterval(() => {
    const agora = Date.now();
    // Se o aparelho ficou congelado (tela apagada), não saia assumindo a sala ao acordar.
    if (agora - ultimoTick > 3000) ultimoHost = agora;
    ultimoTick = agora;
    if (fechado || conexao !== 'ok' || removido) return;

    if (!estado) {
      pedirEntrada();
      if (!vazia && agora - inicio > ESPERA_SALA) {
        vazia = true;
        avisar();
      }
      return;
    }

    if (souHost()) {
      if (agora - ultimaBatida >= BATIDA) publicar();
      return;
    }

    if (!estouDentro()) pedirEntrada();

    // Migração de host: fila na ordem de entrada, só entre quem está online.
    const fila = estado.tecnicos.filter(
      (t) => !t.bot && t.id !== estado.hostId && (t.id === eu.id || online.includes(t.id)),
    );
    const posicao = fila.findIndex((t) => t.id === eu.id);
    if (posicao >= 0 && agora - ultimoHost > SILENCIO_HOST + posicao * DEGRAU) assumir();
  }, 1000);

  // Relógio do leilão: só o host anda com ele.
  const cronometro = setInterval(() => {
    if (fechado || conexao !== 'ok' || !souHost()) return;
    const agora = Date.now();
    gravar(avancar(botsAgem(estado, agora), agora));
  }, 250);

  function enviar(acao) {
    const completa = { ...acao, de: eu.id };
    if (souHost()) gravar(reduzir(estado, { ...completa, agora: Date.now() }));
    else if (conexao === 'ok') canal.send({ type: 'broadcast', event: 'acao', payload: completa });
  }

  // Sala sem ninguém: quem chegou pode abrir de novo como dono.
  function abrir() {
    if (estado) return;
    estado = novaSala(codigo, eu);
    vazia = false;
    jaEstive = true;
    publicar();
    avisar();
  }

  function fechar() {
    if (fechado) return;
    diagnostico(null);
    fechado = true;
    clearInterval(relogio);
    clearInterval(cronometro);
    if (canal) cliente.removeChannel(canal);
  }

  // Sair de verdade: avisa a sala, apaga o estado salvo e desconecta.
  async function sair() {
    enviar({ tipo: 'sair' });
    salvar(chave, null);
    fechado = true;
    clearInterval(relogio);
    clearInterval(cronometro);
    await new Promise((ok) => setTimeout(ok, 300)); // dá tempo da mensagem sair
    diagnostico(null);
    if (canal) cliente.removeChannel(canal);
  }

  avisar();
  return { enviar, abrir, fechar, sair };
}

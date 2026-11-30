// Regras da sala. Funções puras: recebem o estado e uma ação, devolvem o novo estado.
// Só o host roda isto "valendo"; os outros recebem o resultado pronto.
import { escolherDraft, iniciarLeilao, reduzirLeilao, RITMOS } from './auction.js';
import { propor, reagir, responder } from './extras.js';
import { jogarProximo, jogarTudo, montarCampeonato, penalti, reSimular, usarCarta } from './campeonato.js';

export const MAX_TECNICOS = 16;
export const MIN_TECNICOS = 2; // conta bots: dá para jogar sozinho contra bots

const NOMES_BOT = ['Telê Bot', 'Felipão Bot', 'Zagallo Bot', 'Muricy Bot', 'Tite Bot', 'Luxa Bot', 'Abel Bot', 'Mano Bot', 'Cuca Bot', 'Renato Bot', 'Parreira Bot', 'Dorival Bot', 'Jesus Bot', 'Sampaoli Bot', 'Diniz Bot'];

export const MODOS_IDS = ['br', 'eu', 'wc', 'lib', 'ucl', 'lendas', 'mix'];

export const STATS = [
  { id: true, nome: 'Stats visíveis' },
  { id: false, nome: 'Stats ocultas' },
];

export const EM_CAMPO = [
  { id: 5, nome: '5 em campo' },
  { id: 11, nome: '11 em campo' },
];

export const FORMATOS = [
  { id: 'pontos', nome: 'Pontos corridos' },
  { id: 'mata', nome: 'Mata-mata' },
  { id: 'ambos', nome: 'Os dois' },
];

const vale = (lista, id) => lista.some((o) => o.id === id);

function limparNome(nome) {
  return String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Técnico';
}

function nomeLivre(tecnicos, nome, meuId) {
  const usados = tecnicos.filter((t) => t.id !== meuId).map((t) => t.nome.toLowerCase());
  if (!usados.includes(nome.toLowerCase())) return nome;
  let n = 2;
  while (usados.includes(`${nome} ${n}`.toLowerCase())) n += 1;
  return `${nome} ${n}`;
}

export function novaSala(codigo, dono) {
  return {
    codigo,
    epoch: 1, // sobe toda vez que o host muda
    v: 1, // sobe a cada mudança de estado
    hostId: dono.id,
    fase: 'lobby',
    config: { modo: 'br', stats: true, emCampo: 11, formato: 'ambos', ritmo: 'normal', kings: false },
    tecnicos: [{ id: dono.id, nome: limparNome(dono.nome) }],
  };
}

// Devolve o MESMO objeto quando nada muda (é assim que o host sabe que não precisa reenviar).
export function reduzir(s, a) {
  if (!s || !a || !a.de) return s;
  const souHost = a.de === s.hostId;

  switch (a.tipo) {
    case 'entrar': {
      const nome = limparNome(a.nome);
      const atual = s.tecnicos.find((t) => t.id === a.de);
      if (atual) {
        const novo = nomeLivre(s.tecnicos, nome, a.de);
        if (novo === atual.nome) return s;
        return { ...s, tecnicos: s.tecnicos.map((t) => (t.id === a.de ? { ...t, nome: novo } : t)) };
      }
      if (s.fase !== 'lobby' || s.tecnicos.length >= MAX_TECNICOS) return s;
      return { ...s, tecnicos: [...s.tecnicos, { id: a.de, nome: nomeLivre(s.tecnicos, nome, a.de) }] };
    }

    case 'sair': {
      if (s.fase !== 'lobby' || !s.tecnicos.some((t) => t.id === a.de)) return s;
      const tecnicos = s.tecnicos.filter((t) => t.id !== a.de);
      if (!souHost) return { ...s, tecnicos };
      // o dono saiu: passa a sala para o próximo da lista
      const proximo = tecnicos.find((t) => !t.bot);
      return proximo ? { ...s, tecnicos, hostId: proximo.id, epoch: s.epoch + 1 } : { ...s, tecnicos };
    }

    case 'bot': {
      if (!souHost || s.fase !== 'lobby' || s.tecnicos.length >= MAX_TECNICOS) return s;
      const usados = s.tecnicos.map((t) => t.nome);
      const nome = NOMES_BOT.find((n) => !usados.includes(n)) || `Bot ${s.tecnicos.length + 1}`;
      const id = `bot-${Date.now().toString(36)}-${s.tecnicos.length}`;
      return { ...s, tecnicos: [...s.tecnicos, { id, nome, bot: true }] };
    }

    case 'remover': {
      if (!souHost || s.fase !== 'lobby' || a.alvo === s.hostId) return s;
      if (!s.tecnicos.some((t) => t.id === a.alvo)) return s;
      return { ...s, tecnicos: s.tecnicos.filter((t) => t.id !== a.alvo) };
    }

    case 'config': {
      if (!souHost || s.fase !== 'lobby') return s;
      const c = { ...s.config };
      if (MODOS_IDS.includes(a.modo)) c.modo = a.modo;
      if (typeof a.stats === 'boolean') c.stats = a.stats;
      if (vale(EM_CAMPO, a.emCampo)) c.emCampo = a.emCampo;
      if (vale(FORMATOS, a.formato)) c.formato = a.formato;
      if (RITMOS[a.ritmo]) c.ritmo = a.ritmo;
      if (typeof a.kings === 'boolean') c.kings = a.kings;
      if (a.tipoLeilao === 'leilao' || a.tipoLeilao === 'draft') c.tipo = a.tipoLeilao;
      if (['modo', 'stats', 'emCampo', 'formato', 'ritmo', 'kings', 'tipo'].every((k) => c[k] === s.config[k])) return s;
      return { ...s, config: c };
    }

    case 'comecar': {
      if (!souHost || s.fase !== 'lobby' || s.tecnicos.length < MIN_TECNICOS) return s;
      return iniciarLeilao(s, a.agora || Date.now());
    }

    case 'campeonato': {
      if (!souHost || s.fase !== 'escalacao') return s;
      const semente = Math.floor(Math.random() * 2 ** 31);
      return { ...s, fase: 'campeonato', camp: montarCampeonato(s, semente) };
    }

    case 'revelar': {
      if (!souHost || s.fase !== 'campeonato' || !s.camp || s.camp.campeao) return s;
      return a.tudo ? jogarTudo(s, a.agora || Date.now()) : jogarProximo(s, a.agora || Date.now());
    }

    // pênaltis: quem bate escolhe o canto, quem defende escolhe o pulo; o dono pode sortear se alguém sumir
    case 'penalti': {
      if (s.fase !== 'campeonato' || !s.camp) return s;
      if (a.sortear && !souHost) return s;
      return penalti(s, a.de, a.passo, a.jogo, a.zona, a.agora || Date.now(), !!a.sortear, Number(a.forca));
    }

    // regras Kings: usar a carta secreta com o jogo rolando
    case 'carta': {
      if (s.fase !== 'campeonato' || !s.camp) return s;
      return usarCarta(s, a.de, a.carta, a.agora || Date.now());
    }

    case 'escolher':
      return escolherDraft(s, a.de, a.id, a.agora || Date.now());

    case 'reacao':
      return reagir(s, a.de, a.e, a.agora || Date.now());

    case 'propor':
      return propor(s, a.de, a.para, a.meu, a.deles);

    case 'responder':
      return responder(s, a.de, a.id, !!a.aceitar);

    case 'fimAoVivo': {
      if (!souHost || s.fase !== 'campeonato' || !s.camp || !s.camp.aoVivo) return s;
      return { ...s, camp: { ...s.camp, aoVivo: null } };
    }

    case 'reiniciar': {
      if (!souHost || s.fase === 'lobby') return s;
      const { times, leilao, camp, reacoes, propostas, ...resto } = s;
      // guarda o campeão no ranking da galera
      if (camp && camp.campeao) {
        const dono = s.tecnicos.find((t) => t.id === camp.campeao);
        const caro = Object.values(times || {}).flatMap((t) => Object.entries(t.pagos || {})).sort((x, y) => y[1] - x[1])[0];
        resto.historico = [...(s.historico || []), { campeao: dono ? dono.nome : '?', bot: !!(dono && dono.bot), modo: s.config.modo, quando: a.agora || Date.now(), caro: caro ? { id: caro[0], valor: caro[1] } : null }].slice(-50);
      }
      return { ...resto, fase: 'lobby' };
    }

    case 'foto': {
      if (!souHost || typeof a.id !== 'string') return s;
      const url = String(a.url || '').trim();
      if (url && !/^https:\/\//.test(url)) return s;
      return { ...s, fotos: { ...(s.fotos || {}), [a.id]: url } };
    }

    default: {
      // substituição com o jogo rolando: no máximo 3 por partida
      const acao = a.tipo === 'substituir' && s.fase === 'campeonato' && s.camp && s.camp.aoVivo ? { ...a, limite: 3 } : a;
      const novo = reduzirLeilao(s, acao);
      // mudou tática/formação com o jogo rolando: o resto da partida é simulado de novo
      if (novo !== s && s.fase === 'campeonato') return reSimular(novo, a.de, a.agora || Date.now());
      return novo;
    }
  }
}

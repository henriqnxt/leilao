import { useEffect, useRef, useState } from 'react';
import { TEMPO_DRAFT, cabe, disponiveisDraft, vezDoDraft } from '../engine/auction.js';
import { jogador } from '../data/jogadores.js';
import { NOME_SETOR, SETOR } from '../engine/posicoes.js';
import { som } from '../lib/efeitos.js';
import Topo, { AvisoRede } from '../components/Topo.jsx';
import Campo from '../components/Campo.jsx';
import { CartaMini } from '../components/Carta.jsx';
import Reacoes from '../components/Reacoes.jsx';
import { CORES_TEC } from './Lobby.jsx';

// Draft: sem dinheiro. Cada técnico escolhe um jogador na sua vez (ida e volta, em cobrinha).
export default function Draft({ estado, eu, desvio = 0, conexao, enviar }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  const { leilao: L, times, tecnicos, config } = estado;
  const [setor, setSetor] = useState('TODOS');
  const vez = vezDoDraft(L);
  const minhaVez = vez === eu.id;
  const nome = (id) => (tecnicos.find((t) => t.id === id) || {}).nome || '?';
  const cor = (id) => CORES_TEC[Math.max(0, tecnicos.findIndex((t) => t.id === id)) % CORES_TEC.length];
  const resta = Math.max(0, Math.ceil((L.fim + desvio - agora) / 1000));
  const lista = disponiveisDraft(estado)
    .map(jogador)
    .filter((j) => setor === 'TODOS' || SETOR[j.pos] === setor)
    .sort((a, b) => (config.stats ? b.nota - a.nota : a.nome.localeCompare(b.nome)));
  const meu = times[eu.id];

  const ult = useRef(null);
  useEffect(() => {
    if (L.ultimo && ult.current !== L.ultimo.quando) {
      ult.current = L.ultimo.quando;
      som('martelo');
    }
  }, [L.ultimo]);
  useEffect(() => {
    if (minhaVez) som('vira');
  }, [minhaVez, L.pick]);

  const ultimo = L.ultimo ? jogador(L.ultimo.id) : null;

  return (
    <main className="pagina">
      <Topo>
        <span className="chip">
          Sala <strong>{estado.codigo}</strong>
        </span>
        <span className="chip">Draft</span>
      </Topo>
      <AvisoRede conexao={conexao} />

      <section className={`painel draft-vez ${minhaVez ? 'minha' : ''}`} style={{ '--c': cor(vez) }}>
        <div>
          <span className="sobre">Escolha {L.pick + 1}</span>
          <h2>{minhaVez ? 'Sua vez de escolher!' : `Vez de ${nome(vez)}`}</h2>
          {ultimo && (
            <p className="dica" style={{ textAlign: 'left' }}>
              Última: <b style={{ color: 'var(--chalk)' }}>{nome(L.ultimo.tid)}</b> pegou <b style={{ color: 'var(--gold)' }}>{ultimo.nome}</b> ({ultimo.pos})
            </p>
          )}
        </div>
        <div className="draft-relogio" style={{ '--p': `${(resta * 1000) / TEMPO_DRAFT}` }}>
          <b>{resta}</b>
          <small>seg</small>
        </div>
      </section>

      <div className="draft-ordem">
        {L.ordem.map((tid) => (
          <span key={tid} className={tid === vez ? 'agora' : ''} style={{ '--c': cor(tid) }}>
            {nome(tid)} <small>{times[tid].vagas.filter(Boolean).length}/{config.emCampo}</small>
          </span>
        ))}
      </div>

      <div className="duas">
        <div className="coluna">
          <div className="seg" style={{ flexWrap: 'wrap' }}>
            {['TODOS', 'GOL', 'DEF', 'MEI', 'ATA'].map((k) => (
              <button key={k} type="button" aria-pressed={setor === k} onClick={() => setSetor(k)}>
                {k === 'TODOS' ? 'Todos' : NOME_SETOR[k]}
              </button>
            ))}
          </div>
          <div className="draft-grade">
            {lista.map((j) => {
              const pode = minhaVez && cabe(estado, eu.id, j.id);
              return (
                <button key={j.id} type="button" className={`draft-carta ${pode ? 'pode' : ''}`} disabled={!pode} onClick={() => enviar({ tipo: 'escolher', id: j.id })}>
                  <CartaMini j={j} modo={config.modo} mostrarStats={config.stats} />
                  <b>{j.nome}</b>
                  <small>
                    {j.pos} · {j.comp}
                  </small>
                  {config.stats && <i>{j.nota}</i>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="coluna">
          <section className="painel">
            <span className="sobre">Seu time</span>
            <Campo emCampo={config.emCampo} formacao={meu.formacao} vagas={meu.vagas} modo={config.modo} mostrarStats={config.stats} />
          </section>
        </div>
      </div>
      <Reacoes estado={estado} eu={eu} enviar={enviar} desvio={desvio} nome={nome} cor={cor} />
    </main>
  );
}

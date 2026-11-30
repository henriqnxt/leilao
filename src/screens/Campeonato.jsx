import { useEffect, useRef, useState } from 'react';
import AoVivo, { duracaoDe } from '../components/AoVivo.jsx';
import { classificacao, classificados, forca, nomeDoProximo, pendentes } from '../engine/campeonato.js';
import Penaltis from '../components/Penaltis.jsx';
import Reacoes from '../components/Reacoes.jsx';
import Banco from '../components/Banco.jsx';
import { craqueDoJogo, premios } from '../engine/notas.js';
import { compartilharCard } from '../lib/cardCampeao.js';
import { MODOS } from '../data/jogadores.js';
import { CARTAS, cartasDisponiveis } from '../engine/kings.js';
import { DURACAO } from '../engine/campeonato.js';
import PainelTatica from '../components/PainelTatica.jsx';
import { confete, som } from '../lib/efeitos.js';
import Topo, { AvisoRede } from '../components/Topo.jsx';
import { CORES_TEC } from './Lobby.jsx';

function Jogo({ g, nome, estado }) {
  if (g.folga) {
    return (
      <div className="jogo">
        <span className="t a ganhou">{nome(g.a)}</span>
        <span className="placar" style={{ fontSize: 13 }}>
          folga
        </span>
        <span className="t" style={{ color: 'var(--mute)' }}>
          passa direto
        </span>
      </div>
    );
  }
  const gols = (t) => g.gols.filter((x) => x.t === t).map((x) => `${x.nome} ${x.min}'`);
  return (
    <div className="jogo">
      <span className={`t a ${g.vence === g.a ? 'ganhou' : ''}`}>{nome(g.a)}</span>
      <span className="placar">
        {g.ga} × {g.gb}
      </span>
      <span className={`t ${g.vence === g.b ? 'ganhou' : ''}`}>{nome(g.b)}</span>
      {(g.gols.length > 0 || g.pen || g.penPendente) && (
        <div className="gols">
          {gols(g.a).join(', ')}
          {gols(g.a).length && gols(g.b).length ? '  |  ' : ''}
          {gols(g.b).join(', ')}
          {g.pen ? ` — Pênaltis: ${g.pen[0]} × ${g.pen[1]}` : ''}
          {g.penPendente ? ' — Pênaltis em andamento' : ''}
        </div>
      )}
      {estado && (() => {
        const c = craqueDoJogo(estado, g);
        return c ? (
          <div className="craque">
            <span>Craque do jogo</span> <b>{c.nome}</b> <i>{c.nota.toFixed(1)}</i> <small>{nome(c.t)}</small>
          </div>
        ) : null;
      })()}
    </div>
  );
}

const pendentesOuFeitos = (camp) => {
  const ult = camp.passos[camp.passos.length - 1];
  return ult ? ult.jogos.flatMap((g) => (g.disputa ? g.disputa.cob : [])) : [];
};

export default function Campeonato({ estado, eu, souHost, conexao, enviar, desvio = 0 }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 400);
    return () => clearInterval(t);
  }, []);
  const { camp, tecnicos } = estado;
  const nome = (id) => (tecnicos.find((t) => t.id === id) || {}).nome || '?';
  const ids = tecnicos.map((t) => t.id);
  const ao = camp.aoVivo;
  const passoAo = ao ? camp.passos[ao.passo] : null;
  const inicioAo = ao ? ao.inicio + desvio : 0;
  const aoVivo = !!ao && agora < inicioAo + duracaoDe(passoAo);
  // a rodada ao vivo só entra na tabela e na lista quando o jogo acaba
  const vistos = camp.passos.slice(0, aoVivo ? camp.visto - 1 : camp.visto);
  const cor = (id) => CORES_TEC[Math.max(0, tecnicos.findIndex((t) => t.id === id)) % CORES_TEC.length];
  useEffect(() => {
    if (souHost && ao && !aoVivo) enviar({ tipo: 'fimAoVivo' });
  }, [souHost, ao, aoVivo, enviar]);
  const rodadas = vistos.filter((p) => p.tipo === 'rodada');
  const temTabela = camp.passos.some((p) => p.tipo === 'rodada');
  const tabela = temTabela ? classificacao(ids, rodadas.map((p) => p.jogos)) : [];
  const vagasMata = camp.formato === 'ambos' ? classificados(ids.length) : 0;
  // deixa a última cobrança da final aparecer antes de anunciar o campeão
  const ultimaCob = Math.max(0, ...pendentesOuFeitos(camp).map((c) => c.quando || 0));
  const acabou = !!camp.campeao && !aoVivo && !pendentes(camp).length && agora > ultimaCob + desvio + 3500;
  const proximo = acabou ? null : nomeDoProximo(estado, camp);
  const [mudando, setMudando] = useState(false);
  // pênaltis só começam quando o jogo ao vivo termina; os do próprio técnico aparecem primeiro
  const pend = aoVivo ? [] : pendentes(camp).sort((x, y) => Number(y.g.a === eu.id || y.g.b === eu.id) - Number(x.g.a === eu.id || x.g.b === eu.id));
  // a última disputa que acabou continua na tela até o próximo jogo (pra ver a última cobrança)
  const [disputas, setDisputas] = useState([]);
  useEffect(() => {
    setDisputas((velhas) => {
      const ids = pend.map((p) => `${p.passo}:${p.jogo}`);
      const novas = [...velhas.filter((x) => !ids.includes(x)), ...ids];
      return novas.length === velhas.length && novas.every((x, k) => x === velhas[k]) ? velhas : novas;
    });
  }, [pend.map((p) => `${p.passo}:${p.jogo}`).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (aoVivo) setDisputas([]);
  }, [aoVivo]);
  const naTela = aoVivo
    ? []
    : disputas
        .map((k) => {
          const [i, j] = k.split(':').map(Number);
          const g = camp.passos[i] && camp.passos[i].jogos[j];
          return g && g.disputa ? { passo: i, jogo: j, g } : null;
        })
        .filter(Boolean)
        .sort((x, y) => Number(y.g.a === eu.id || y.g.b === eu.id) - Number(x.g.a === eu.id || x.g.b === eu.id));
  const esperandoPen = pend.length > 0;
  const noJogoAoVivo = aoVivo && passoAo.jogos.some((g) => !g.folga && (g.a === eu.id || g.b === eu.id));
  // regras Kings: minha carta secreta no jogo ao vivo
  const meuJogoAo = noJogoAoVivo ? passoAo.jogos.find((g) => !g.folga && (g.a === eu.id || g.b === eu.id)) : null;
  const minutoAo = aoVivo ? Math.floor(((agora - inicioAo) / DURACAO) * 90) : -1;
  const minhasCartas = meuJogoAo && estado.config.kings ? cartasDisponiveis(meuJogoAo, eu.id, minutoAo) : [];
  const [usando, setUsando] = useState(null);

  const avisou = useRef(false);
  useEffect(() => {
    if (acabou && !avisou.current) {
      avisou.current = true;
      som('bum');
      confete(window.innerWidth / 2, window.innerHeight / 3);
    }
  }, [acabou]);
  useEffect(() => {
    if (camp.visto > 0) som('martelo');
  }, [camp.visto]);

  return (
    <main className="pagina">
      <Topo>
        <span className="chip">
          Sala <strong>{estado.codigo}</strong>
        </span>
      </Topo>
      <AvisoRede conexao={conexao} />

      {acabou ? (
        <section className="painel campeao">
          <svg viewBox="0 0 100 120" aria-hidden="true">
            <defs>
              <linearGradient id="taca" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff3c4" />
                <stop offset="1" stopColor="#c8902a" />
              </linearGradient>
            </defs>
            <path d="M28 8h44v22c0 18-10 30-22 32-12-2-22-14-22-32z" fill="url(#taca)" />
            <path d="M28 16H14c0 14 8 22 16 24M72 16h14c0 14-8 22-16 24" stroke="#c8902a" strokeWidth="5" fill="none" />
            <path d="M42 62h16v22h12v14H30V84h12z" fill="url(#taca)" />
            <rect x="24" y="100" width="52" height="12" rx="3" fill="#8f5f10" />
          </svg>
          <span className="sobre">Campeão</span>
          <b>{nome(camp.campeao)}</b>
          <span style={{ color: 'var(--mute)' }}>{camp.campeao === eu.id ? 'É você! Pode zoar o grupo.' : 'Parabéns pro campeão.'}</span>
          <button
            type="button"
            className="btn escuro"
            style={{ marginTop: 12 }}
            onClick={() =>
              compartilharCard({
                campeao: nome(camp.campeao),
                time: estado.times[camp.campeao],
                emCampo: estado.config.emCampo,
                modo: (MODOS.find((m) => m.id === estado.config.modo) || {}).nome || '',
                premios: premios(estado),
              })
            }
          >
            Compartilhar card do campeão
          </button>
          {(() => {
            const p = premios(estado);
            if (!p) return null;
            return (
              <div className="premios">
                {p.artilheiro && (
                  <div>
                    <small>Artilheiro</small>
                    <b>{p.artilheiro.nome}</b>
                    <span>{p.artilheiro.gols} gols · {nome(p.artilheiro.t)}</span>
                  </div>
                )}
                {p.craque && (
                  <div>
                    <small>Craque do campeonato</small>
                    <b>{p.craque.nome}</b>
                    <span>média {p.craque.media.toFixed(1)} · {nome(p.craque.t)}</span>
                  </div>
                )}
                {p.goleiro && (
                  <div>
                    <small>Luva de ouro</small>
                    <b>{p.goleiro.nome}</b>
                    <span>média {p.goleiro.media.toFixed(1)} · {nome(p.goleiro.t)}</span>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      ) : (
        <div>
          <span className="sobre">Campeonato</span>
          <h1 className="titulo" style={{ fontSize: 'clamp(32px,5vw,52px)', marginTop: 6 }}>
            {aoVivo ? (
              <>
                {passoAo.nome} <em>ao vivo</em>
              </>
            ) : camp.visto === 0 ? (
              <>
                Bola <em>rolando</em>
              </>
            ) : (
              vistos[vistos.length - 1].nome
            )}
          </h1>
          <p className="texto" style={{ marginTop: 8 }}>
            {souHost ? 'Você revela os jogos, rodada por rodada.' : 'O dono da sala revela os jogos, rodada por rodada.'}
          </p>
        </div>
      )}

      <div className="duas">
        <div className="coluna">
          {aoVivo && <AoVivo key={ao.passo} passo={passoAo} inicio={inicioAo} estado={estado} eu={eu} nome={nome} cor={cor} />}
          <Reacoes estado={estado} eu={eu} enviar={enviar} desvio={desvio} nome={nome} cor={cor} compacto />
          {noJogoAoVivo && estado.config.kings && (
            <section className="minhas-cartas">
              <span className="sobre">Sua carta secreta</span>
              {minhasCartas.length === 0 ? (
                <p className="dica" style={{ textAlign: 'left' }}>Você já usou sua carta neste jogo.</p>
              ) : (
                <div className="cartas-k">
                  {minhasCartas.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`carta-kings mini ${usando === c ? 'usando' : ''}`}
                      disabled={minutoAo < 1 || minutoAo >= 89}
                      onClick={() => {
                        setUsando(c);
                        enviar({ tipo: 'carta', carta: c });
                        som('lance');
                        setTimeout(() => setUsando(null), 1500);
                      }}
                    >
                      <i>{CARTAS[c].icone}</i>
                      <b>{CARTAS[c].nome}</b>
                      <small>{CARTAS[c].texto}</small>
                      <span className="usar">Usar agora</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          {noJogoAoVivo && (
            <>
              <button type="button" className="btn ouro" onClick={() => setMudando((m) => !m)}>
                {mudando ? 'Fechar' : 'Mudar tática agora'}
                <small>vale para o resto do jogo</small>
              </button>
              {mudando && <PainelTatica estado={estado} eu={eu} enviar={enviar} titulo="Mudança com o jogo rolando" comInstrucoes={false} />}
              {mudando && <Banco estado={estado} eu={eu} enviar={enviar} aoVivo />}
            </>
          )}
          {naTela.map((p) => (
            <Penaltis key={`${p.passo}:${p.jogo}`} g={p.g} passo={p.passo} jogo={p.jogo} eu={eu} nome={nome} cor={cor} enviar={enviar} souHost={souHost} destaque={p.g.a === eu.id || p.g.b === eu.id} />
          ))}
          {!aoVivo && !acabou && !esperandoPen && proximo && <PainelTatica estado={estado} eu={eu} enviar={enviar} titulo={`Seu time para: ${proximo}`} />}
          {!aoVivo && !acabou && !esperandoPen && proximo && <Banco estado={estado} eu={eu} enviar={enviar} />}
          {[...vistos].reverse().map((p) => (
            <section className="painel" key={p.nome}>
              <span className="sobre">{p.nome}</span>
              {p.jogos.map((g, k) => (
                <Jogo key={k} g={g} nome={nome} estado={estado} />
              ))}
            </section>
          ))}
          {camp.visto === 0 && (
            <section className="painel">
              <span className="sobre">Força dos times</span>
              {[...ids]
                .sort((a, b) => forca(estado, b).geral - forca(estado, a).geral)
                .map((id) => (
                  <div className="kv" key={id} style={{ padding: '6px 0' }}>
                    <span>
                      {nome(id)}
                      {id === eu.id ? ' (você)' : ''}
                    </span>
                    <b>
                      {forca(estado, id).geral}
                    </b>
                  </div>
                ))}
            </section>
          )}
        </div>
        <div className="coluna">
          {temTabela && (
            <section className="painel">
              <span className="sobre">Classificação</span>
              <div className="rolagem">
                <table className="tabela">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Técnico</th>
                      <th>P</th>
                      <th>J</th>
                      <th>V</th>
                      <th>SG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tabela.map((l, k) => (
                      <tr key={l.id} className={`${l.id === eu.id ? 'eu' : ''} ${k < vagasMata ? 'vai' : ''}`}>
                        <td>{k + 1}</td>
                        <td>
                          <span className="av" style={{ '--c': CORES_TEC[ids.indexOf(l.id) % CORES_TEC.length], width: 20, height: 20, fontSize: 11, display: 'inline-grid', marginRight: 8, verticalAlign: 'middle' }}>
                            {nome(l.id)[0].toUpperCase()}
                          </span>
                          {nome(l.id)}
                        </td>
                        <td>{l.pts}</td>
                        <td>{l.j}</td>
                        <td>{l.v}</td>
                        <td>{l.gp - l.gc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {vagasMata > 0 && <p className="dica" style={{ textAlign: 'left', marginTop: 8 }}>{vagasMata === 4 ? 'Os 4 primeiros vão para a semifinal.' : 'Os 2 primeiros vão direto para a final.'}</p>}
            </section>
          )}
          {souHost && aoVivo && (
            <button type="button" className="btn escuro" onClick={() => enviar({ tipo: 'fimAoVivo' })}>
              Ver resultado agora
            </button>
          )}
          {!aoVivo && esperandoPen && <p className="dica">Pênaltis em andamento — o campeonato segue quando acabarem.</p>}
          {souHost && !acabou && !aoVivo && !esperandoPen && (
            <>
              <button type="button" className="btn ouro grande" onClick={() => enviar({ tipo: 'revelar' })}>
                {proximo ? `Jogar: ${proximo}` : 'Ver resultado'}
              </button>
              <button type="button" className="link" onClick={() => enviar({ tipo: 'revelar', tudo: true })}>
                Pular para o final
              </button>
            </>
          )}
          {souHost && acabou && (
            <button type="button" className="btn ouro grande" onClick={() => enviar({ tipo: 'reiniciar' })}>
              Nova partida com a mesma galera
            </button>
          )}
          {!souHost && acabou && <p className="nota-rodape">O dono da sala pode começar uma nova partida.</p>}
        </div>
      </div>
    </main>
  );
}

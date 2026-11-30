import { useState } from 'react';
import { EM_CAMPO, FORMATOS, MAX_TECNICOS, MIN_TECNICOS } from '../engine/state.js';
import { MODOS } from '../data/jogadores.js';
import { RITMOS, tamanhoDoPote } from '../engine/auction.js';
import { jogador } from '../data/jogadores.js';
import Topo, { AvisoRede } from '../components/Topo.jsx';
import { Emblema } from '../components/Carta.jsx';

export const CORES_TEC = ['#9fd6ff', '#f2c14e', '#3ddc84', '#ff8a65', '#c792ea', '#ff6b9a', '#7fe0d0', '#ffd166', '#a3b8ff', '#e9a3ff', '#b5e48c', '#ffb4a2', '#90dbf4', '#f7d6e0', '#ffc6ff', '#caffbf'];

export default function Lobby({ estado, online, eu, souHost, conexao, enviar, aoSair }) {
  const [recado, setRecado] = useState('');
  const { codigo, tecnicos, config, hostId } = estado;
  const dono = tecnicos.find((t) => t.id === hostId);
  const link = `${window.location.origin}${window.location.pathname}#/s/${codigo}`;

  async function convidar() {
    const texto = `Bora pro Leilão das Lendas? Sala ${codigo}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Leilão das Lendas', text: texto, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setRecado('Link copiado');
    } catch (erro) {
      if (erro && erro.name === 'AbortError') return;
      setRecado(link);
    }
    setTimeout(() => setRecado(''), 4000);
  }

  const config_ = (mudanca) => enviar({ tipo: 'config', ...mudanca });

  return (
    <main className="pagina">
      <Topo>
        <span className="chip">
          Sala <strong>{codigo}</strong>
        </span>
      </Topo>
      <AvisoRede conexao={conexao} />

      <div className="duas">
        <div className="coluna">
          <section className="painel">
            <span className="sobre">Modo de jogo</span>
            {!souHost && <p className="texto" style={{ fontSize: 13, marginTop: 4 }}>Quem escolhe é {dono ? dono.nome : 'o dono da sala'}.</p>}
            <div className="modos" style={{ marginTop: 10 }}>
              {MODOS.map((m) => (
                <button key={m.id} type="button" className={`modo ${m.id}`} aria-pressed={config.modo === m.id} disabled={!souHost} onClick={() => config_({ modo: m.id })}>
                  <div className={`emb carta ${m.id}`} style={{ position: 'absolute', inset: 'auto', right: -26, top: -26, width: 150, height: 150, opacity: 0.35 }}>
                    <Emblema modo={m.id} />
                  </div>
                  <span className="marca-ok" aria-hidden="true">
                    {config.modo === m.id && (
                      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#06100c" strokeWidth="3.5">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    )}
                  </span>
                  <h3>{m.nome}</h3>
                  <p>{m.texto}</p>
                  <span className="regra">● {m.regra}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="painel opcoes">
            <div>
              <span className="sobre">Stats nas cartas</span>
              <div className="seg" style={{ marginTop: 8 }}>
                <button type="button" aria-pressed={config.stats} disabled={!souHost} onClick={() => config_({ stats: true })}>
                  Visíveis
                </button>
                <button type="button" aria-pressed={!config.stats} disabled={!souHost} onClick={() => config_({ stats: false })}>
                  Ocultas
                </button>
              </div>
            </div>
            <div>
              <span className="sobre">Tamanho do time</span>
              <div className="seg" style={{ marginTop: 8 }}>
                {EM_CAMPO.map((o) => (
                  <button key={o.id} type="button" aria-pressed={config.emCampo === o.id} disabled={!souHost} onClick={() => config_({ emCampo: o.id })}>
                    {o.nome}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="sobre">Campeonato</span>
              <div className="seg" style={{ marginTop: 8 }}>
                {FORMATOS.map((o) => (
                  <button key={o.id} type="button" aria-pressed={config.formato === o.id} disabled={!souHost} onClick={() => config_({ formato: o.id })}>
                    {o.nome}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="sobre">Como montar os times</span>
              <div className="seg" style={{ marginTop: 8 }}>
                <button type="button" aria-pressed={(config.tipo || 'leilao') === 'leilao'} disabled={!souHost} onClick={() => config_({ tipoLeilao: 'leilao' })}>
                  Leilão (R$ 100)
                </button>
                <button type="button" aria-pressed={config.tipo === 'draft'} disabled={!souHost} onClick={() => config_({ tipoLeilao: 'draft' })}>
                  Draft (cada um escolhe)
                </button>
              </div>
            </div>
            <div>
              <span className="sobre">Ritmo do leilão</span>
              <div className="seg" style={{ marginTop: 8 }}>
                {Object.entries(RITMOS).map(([id, r]) => (
                  <button key={id} type="button" aria-pressed={(config.ritmo || 'normal') === id} disabled={!souHost} onClick={() => config_({ ritmo: id })}>
                    {r.nome}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {(estado.historico || []).length > 0 && (() => {
            const h = estado.historico;
            const titulos = {};
            h.forEach((x) => {
              titulos[x.campeao] = (titulos[x.campeao] || 0) + 1;
            });
            const tabela = Object.entries(titulos).sort((p, q) => q[1] - p[1]);
            const recorde = h.filter((x) => x.caro && x.caro.valor > 0).sort((p, q) => q.caro.valor - p.caro.valor)[0];
            return (
              <section className="painel ranking">
                <span className="sobre">Ranking da galera · {h.length} {h.length === 1 ? 'partida' : 'partidas'}</span>
                <ol>
                  {tabela.slice(0, 8).map(([n, t], i) => (
                    <li key={n}>
                      <span className="pos">{i + 1}º</span>
                      <b>{n}</b>
                      <span className="tacas">{'🏆'.repeat(Math.min(t, 5))}{t > 5 ? ` ×${t}` : ''}</span>
                    </li>
                  ))}
                </ol>
                <p className="dica" style={{ textAlign: 'left' }}>
                  Último campeão: <b style={{ color: 'var(--chalk)' }}>{h[h.length - 1].campeao}</b>
                  {recorde && jogador(recorde.caro.id) ? ` · Contratação mais cara: ${jogador(recorde.caro.id).nome} por R$ ${recorde.caro.valor}` : ''}
                </p>
              </section>
            );
          })()}
          <section className={`painel kings-toggle ${config.kings ? 'on' : ''}`}>
            <div className="kt-topo">
              <div>
                <span className="sobre">Regras malucas</span>
                <h3>Kings League</h3>
              </div>
              <button type="button" className="chave" role="switch" aria-checked={!!config.kings} disabled={!souHost} onClick={() => config_({ kings: !config.kings })}>
                <i />
              </button>
            </div>
            <ul>
              <li><b>Carta secreta</b> para cada técnico em cada jogo: gol dobro, pênalti, VAR, tirar um craque rival ou roubar a carta dele.</li>
              <li><b>O dado</b> no minuto 80: sorteia de 1 contra 1 até 6 contra 6.</li>
              <li><b>Gol vale 2</b> nos minutos finais.</li>
              <li><b>Shootout</b> no lugar dos pênaltis: 1 contra 1 saindo do meio-campo.</li>
            </ul>
          </section>
          <p className="nota-rodape" style={{ textAlign: 'left' }}>
            {config.stats
              ? 'Stats visíveis: todo mundo vê o geral e as stats de cada carta durante o leilão.'
              : 'Stats ocultas: ninguém vê o geral no leilão. Vale a memória: como esse cara jogou naquele ano? As notas aparecem quando o leilão acaba.'}
          </p>
        </div>

        <div className="coluna">
          <section className="painel placa">
            <div className="p">
              <span>Sala</span>
              <b>{codigo}</b>
            </div>
            <div className="cabo" aria-hidden="true" />
            <button type="button" className="btn escuro" style={{ marginTop: 14, width: '100%' }} onClick={convidar}>
              Chamar a galera
            </button>
            <p role="status" style={{ minHeight: 18, margin: '8px 0 0', color: 'var(--gold)', fontSize: 13, wordBreak: 'break-all', textAlign: 'center' }}>
              {recado}
            </p>
          </section>

          <section className="painel">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="sobre">Técnicos</span>
              <span className="sobre">
                {tecnicos.length} de {MAX_TECNICOS}
              </span>
            </div>
            <ol className="lista" style={{ marginTop: 6 }}>
              {tecnicos.map((t, i) => {
                const ligado = t.bot || t.id === eu.id || online.includes(t.id);
                return (
                  <li key={t.id}>
                    <span className="av" style={{ '--c': CORES_TEC[i % CORES_TEC.length] }}>
                      {t.nome[0].toUpperCase()}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.nome}
                        {t.id === eu.id && <span style={{ color: 'var(--mute)', fontWeight: 400 }}> (você)</span>}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--mute)' }}>
                        {t.bot ? 'Bot (joga sozinho)' : t.id === hostId ? 'Dono da sala' : 'Técnico'}
                        {!ligado && ', caiu a conexão'}
                      </span>
                    </span>
                    <span className={`online ${ligado ? '' : 'off'}`} aria-label={ligado ? 'online' : 'offline'} />
                    {souHost && t.id !== hostId && (
                      <button type="button" className="mini-btn" onClick={() => enviar({ tipo: 'remover', alvo: t.id })}>
                        Tirar
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
            {souHost && tecnicos.length < MAX_TECNICOS && (
              <button type="button" className="btn escuro" style={{ width: '100%', marginTop: 10, fontSize: 17 }} onClick={() => enviar({ tipo: 'bot' })}>
                + Adicionar bot
              </button>
            )}
            <p className="dica" style={{ textAlign: 'left', marginTop: 10 }}>
              Nesta partida entram cerca de <b style={{ color: 'var(--chalk)' }}>{tamanhoDoPote(tecnicos.length, config.emCampo, config.ritmo)} jogadores</b> no leilão, sorteados do modo
              escolhido. Muda com o número de técnicos e o tamanho do time, então nem todo craque aparece.
            </p>
          </section>

          {souHost ? (
            <>
              <button type="button" className="btn ouro grande" disabled={tecnicos.length < MIN_TECNICOS} onClick={() => enviar({ tipo: 'comecar' })}>
                Começar o leilão
              </button>
              {tecnicos.length < MIN_TECNICOS && <p className="nota-rodape">Chame mais um técnico ou adicione um bot para começar.</p>}
            </>
          ) : (
            <p className="nota-rodape" style={{ fontSize: 14 }}>
              Esperando {dono ? dono.nome : 'o dono'} começar o leilão.
            </p>
          )}
          <button type="button" className="link" onClick={aoSair}>
            Sair da sala
          </button>
        </div>
      </div>
    </main>
  );
}

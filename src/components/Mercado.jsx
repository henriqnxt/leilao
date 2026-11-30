import { useState } from 'react';
import { jogador } from '../data/jogadores.js';
import { SETOR } from '../engine/posicoes.js';

// Mercado de trocas: jogador por jogador, do mesmo setor. Bot responde na hora.
const STATUS = { aberta: 'esperando resposta', aceita: 'aceita', recusada: 'recusada', cancelada: 'cancelada', invalida: 'não deu mais (o time mudou)' };

export default function Mercado({ estado, eu, enviar, nome, cor, mostrarStats }) {
  const { times, tecnicos } = estado;
  const rivais = tecnicos.filter((t) => t.id !== eu.id);
  const [rival, setRival] = useState(rivais[0] ? rivais[0].id : null);
  const [meu, setMeu] = useState('');
  const [deles, setDeles] = useState('');
  const meus = times[eu.id].vagas.map(jogador).filter((j) => j && !j.base);
  const jm = meu ? jogador(meu) : null;
  const delesLista = rival ? times[rival].vagas.map(jogador).filter((j) => j && !j.base && (!jm || SETOR[j.pos] === SETOR[jm.pos])) : [];
  const propostas = estado.propostas || [];
  const recebidas = propostas.filter((p) => p.para === eu.id && p.status === 'aberta');
  const minhas = propostas.filter((p) => p.de === eu.id).slice(-5).reverse();
  const rot = (j) => `${j.nome} · ${j.pos}${mostrarStats ? ` · ${j.nota}` : ''}`;

  return (
    <section className="painel mercado">
      <span className="sobre">Mercado de trocas</span>
      <p className="dica" style={{ textAlign: 'left' }}>Troque jogador por jogador do mesmo setor. Bot responde na hora; amigo responde na tela dele.</p>

      {recebidas.map((p) => (
        <div key={p.id} className="proposta nova" style={{ '--c': cor(p.de) }}>
          <div>
            <b>{nome(p.de)}</b> quer o seu <b>{jogador(p.deles).nome}</b> pelo <b>{jogador(p.meu).nome}</b>
          </div>
          <div className="proposta-acoes">
            <button type="button" className="btn verde" onClick={() => enviar({ tipo: 'responder', id: p.id, aceitar: true })}>
              Aceitar
            </button>
            <button type="button" className="btn escuro" onClick={() => enviar({ tipo: 'responder', id: p.id, aceitar: false })}>
              Recusar
            </button>
          </div>
        </div>
      ))}

      <div className="seg" style={{ flexWrap: 'wrap' }}>
        {rivais.map((t) => (
          <button key={t.id} type="button" aria-pressed={rival === t.id} onClick={() => { setRival(t.id); setDeles(''); }}>
            {t.nome}
          </button>
        ))}
      </div>
      <label className="campo-form">
        <span>Você dá</span>
        <select className="sel" value={meu} onChange={(e) => { setMeu(e.target.value); setDeles(''); }}>
          <option value="">Escolha um jogador seu</option>
          {meus.map((j) => (
            <option key={j.id} value={j.id}>{rot(j)}</option>
          ))}
        </select>
      </label>
      <label className="campo-form">
        <span>Você recebe</span>
        <select className="sel" value={deles} disabled={!meu} onChange={(e) => setDeles(e.target.value)}>
          <option value="">{meu ? 'Escolha o jogador dele' : 'Primeiro escolha o seu'}</option>
          {delesLista.map((j) => (
            <option key={j.id} value={j.id}>{rot(j)}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="btn ouro"
        disabled={!rival || !meu || !deles}
        onClick={() => {
          enviar({ tipo: 'propor', para: rival, meu, deles });
          setMeu('');
          setDeles('');
        }}
      >
        Propor troca
      </button>

      {minhas.length > 0 && (
        <ul className="propostas">
          {minhas.map((p) => (
            <li key={p.id} className={p.status}>
              <span>
                {jogador(p.meu).nome} ⇄ {jogador(p.deles).nome} <small>com {nome(p.para)}</small>
              </span>
              <span className="st">{STATUS[p.status]}</span>
              {p.status === 'aberta' && (
                <button type="button" className="mini-btn" onClick={() => enviar({ tipo: 'responder', id: p.id, aceitar: false })}>
                  Cancelar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

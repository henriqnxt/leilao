import { useState } from 'react';
import { jogador } from '../data/jogadores.js';
import { vagasDa } from '../engine/formations.js';
import { rendimento } from '../engine/posicoes.js';

// Banco de reservas, capitão e cobrador de pênalti.
// "aoVivo": substituições limitadas a 3 por jogo.
export default function Banco({ estado, eu, enviar, aoVivo, mostrarStats = true }) {
  const t = estado.times[eu.id];
  const banco = t.banco || [];
  const pos = vagasDa(estado.config.emCampo, t.formacao);
  const [reserva, setReserva] = useState(null);
  const titulares = t.vagas.map((id, k) => ({ id, k, j: jogador(id) })).filter((x) => x.j && !x.j.base);
  const restam = 3 - (t.subs || 0);
  const rot = (j) => `${j.nome} · ${j.pos}${mostrarStats ? ` · ${j.nota}` : ''}`;

  return (
    <section className="painel banco">
      <span className="sobre">{aoVivo ? `Substituições (${Math.max(0, restam)} de 3)` : 'Banco, capitão e cobrador'}</span>
      {banco.length === 0 ? (
        <p className="dica" style={{ textAlign: 'left' }}>Sem reservas nesta partida.</p>
      ) : (
        <div className="banco-lista">
          {banco.map((id, i) => {
            const j = jogador(id);
            return (
              <button key={id} type="button" className={`reserva ${reserva === i ? 'sel' : ''}`} disabled={aoVivo && restam <= 0} onClick={() => setReserva(reserva === i ? null : i)}>
                <b>{j.pos}</b>
                <span>{j.nome}</span>
                {mostrarStats && <i>{j.nota}</i>}
              </button>
            );
          })}
        </div>
      )}
      {reserva !== null && (
        <div className="sai-quem">
          <span className="dica" style={{ textAlign: 'left' }}>Quem sai para {jogador(banco[reserva]).nome} entrar?</span>
          <div className="banco-lista">
            {titulares
              .filter((x) => rendimento(jogador(banco[reserva]).pos, pos[x.k], pos.length) > 0)
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="reserva sai"
                  onClick={() => {
                    enviar({ tipo: 'substituir', vaga: x.k, reserva });
                    setReserva(null);
                  }}
                >
                  <b>{pos[x.k]}</b>
                  <span>{x.j.nome}</span>
                </button>
              ))}
          </div>
        </div>
      )}
      {!aoVivo && (
        <div className="duas-sel">
          <label className="campo-form">
            <span>Capitão (+2 no jogo)</span>
            <select className="sel" value={t.capitao || ''} onChange={(e) => enviar({ tipo: 'capitao', id: e.target.value })}>
              <option value="">Ninguém</option>
              {titulares.map((x) => (
                <option key={x.id} value={x.id}>{rot(x.j)}</option>
              ))}
            </select>
          </label>
          <label className="campo-form">
            <span>Cobrador de pênalti</span>
            <select className="sel" value={t.cobrador || ''} onChange={(e) => enviar({ tipo: 'cobrador', id: e.target.value })}>
              <option value="">Automático</option>
              {titulares.filter((x) => x.j.pos !== 'GOL').map((x) => (
                <option key={x.id} value={x.id}>{rot(x.j)}</option>
              ))}
            </select>
          </label>
        </div>
      )}
    </section>
  );
}

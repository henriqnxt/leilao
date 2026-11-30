import { useEffect, useState } from 'react';
import { EMOJIS } from '../engine/extras.js';

// Reações da galera: aparecem subindo na tela de todo mundo por ~3 s.
const VIDA = 3200;

export default function Reacoes({ estado, enviar, desvio = 0, nome, cor, compacto }) {
  const [agora, setAgora] = useState(Date.now());
  const lista = estado.reacoes || [];
  const vivas = lista.filter((r) => agora - (r.t + desvio) < VIDA && agora - (r.t + desvio) > -1500);
  useEffect(() => {
    if (!vivas.length) return undefined;
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [vivas.length]);
  useEffect(() => setAgora(Date.now()), [lista.length]);

  return (
    <>
      <div className="reacoes-voando" aria-live="polite">
        {vivas.map((r) => (
          <div key={r.n} className="reacao-voa" style={{ '--x': `${8 + ((r.n * 37) % 80)}%`, '--c': cor(r.de) }}>
            <i>{r.e}</i>
            <span>{nome(r.de)}</span>
          </div>
        ))}
      </div>
      <div className={`reacoes-barra ${compacto ? 'compacto' : ''}`} role="group" aria-label="Reagir">
        {EMOJIS.map((e) => (
          <button key={e} type="button" onClick={() => enviar({ tipo: 'reacao', e })} aria-label={`Reagir ${e}`}>
            {e}
          </button>
        ))}
      </div>
    </>
  );
}

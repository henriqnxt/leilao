// Card do campeão em imagem (1080x1350) para mandar no grupo.
import { jogador } from '../data/jogadores.js';
import { vagasDa } from '../engine/formations.js';

export async function gerarCard({ campeao, time, emCampo, modo, premios, titulo }) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  try {
    await document.fonts.load('900 80px "Saira Condensed"');
  } catch (e) {
    /* usa a fonte padrão */
  }
  const fundo = x.createLinearGradient(0, 0, 0, H);
  fundo.addColorStop(0, '#0b2a1d');
  fundo.addColorStop(1, '#030706');
  x.fillStyle = fundo;
  x.fillRect(0, 0, W, H);
  // holofotes
  const luz = x.createRadialGradient(W / 2, 260, 20, W / 2, 260, 620);
  luz.addColorStop(0, 'rgba(242,193,78,.35)');
  luz.addColorStop(1, 'rgba(242,193,78,0)');
  x.fillStyle = luz;
  x.fillRect(0, 0, W, H);
  x.textAlign = 'center';
  x.fillStyle = '#f2c14e';
  x.font = '800 40px "Saira Condensed", Impact, sans-serif';
  x.fillText('LEILÃO DAS LENDAS', W / 2, 90);
  x.fillStyle = 'rgba(255,255,255,.6)';
  x.font = '600 30px Inter, sans-serif';
  x.fillText(titulo || 'CAMPEÃO', W / 2, 150);
  // taça
  x.fillStyle = '#f2c14e';
  x.beginPath();
  x.moveTo(W / 2 - 70, 190);
  x.lineTo(W / 2 + 70, 190);
  x.quadraticCurveTo(W / 2 + 70, 320, W / 2, 330);
  x.quadraticCurveTo(W / 2 - 70, 320, W / 2 - 70, 190);
  x.fill();
  x.fillRect(W / 2 - 14, 328, 28, 40);
  x.fillRect(W / 2 - 60, 366, 120, 22);
  x.fillStyle = '#ffffff';
  x.font = '900 120px "Saira Condensed", Impact, sans-serif';
  x.fillText(campeao.toUpperCase(), W / 2, 520, W - 80);
  // time
  const pos = vagasDa(emCampo, time.formacao);
  x.font = '700 30px Inter, sans-serif';
  x.fillStyle = 'rgba(255,255,255,.55)';
  x.fillText(`${time.formacao} · ${modo}`, W / 2, 575);
  const lista = time.vagas.map((id, k) => ({ j: jogador(id), p: pos[k] })).filter((v) => v.j);
  const col = lista.length > 6 ? 2 : 1;
  const porCol = Math.ceil(lista.length / col);
  lista.forEach((v, i) => {
    const cx = col === 2 ? (i < porCol ? 90 : W / 2 + 30) : 200;
    const cy = 650 + (i % porCol) * 62;
    x.textAlign = 'left';
    x.fillStyle = '#f2c14e';
    x.font = '800 26px "Chakra Petch", monospace';
    x.fillText(v.p, cx, cy);
    x.fillStyle = '#ffffff';
    x.font = '700 32px Inter, sans-serif';
    x.fillText(v.j.nome, cx + 80, cy, (col === 2 ? W / 2 - 140 : W - 400));
    x.fillStyle = 'rgba(255,255,255,.45)';
    x.font = '600 22px Inter, sans-serif';
    x.fillText(v.j.comp, cx + 80, cy + 26, (col === 2 ? W / 2 - 140 : W - 400));
  });
  // prêmios
  x.textAlign = 'center';
  const lin = [];
  if (premios && premios.artilheiro) lin.push(`Artilheiro: ${premios.artilheiro.nome} (${premios.artilheiro.gols})`);
  if (premios && premios.craque) lin.push(`Craque: ${premios.craque.nome} (${premios.craque.media.toFixed(1)})`);
  x.fillStyle = 'rgba(242,193,78,.9)';
  x.font = '700 30px Inter, sans-serif';
  lin.forEach((l, i) => x.fillText(l, W / 2, H - 150 + i * 44, W - 80));
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.font = '600 24px Inter, sans-serif';
  x.fillText('henriqnxt.github.io/leilao', W / 2, H - 40);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

export async function compartilharCard(dados) {
  const blob = await gerarCard(dados);
  const arquivo = new File([blob], 'campeao-leilao-das-lendas.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: 'Campeão do Leilão das Lendas' });
      return 'ok';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelou';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'baixou';
}

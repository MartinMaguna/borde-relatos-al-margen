/**
 * Pone la caja "moov" de un MP4 antes de "mdat" (faststart), sin recodificar,
 * para que el video empiece a reproducirse sin descargarlo entero. Corrige los
 * desplazamientos de las tablas stco/co64. Si el archivo ya está bien, o no se
 * puede leer, lo devuelve tal cual.
 */
function cajas(buf, inicio, fin) {
  const out = [];
  let i = inicio;
  while (i + 8 <= fin) {
    let tam = buf.readUInt32BE(i);
    const tipo = buf.toString('latin1', i + 4, i + 8);
    let cabecera = 8;
    if (tam === 1) {
      tam = Number(buf.readBigUInt64BE(i + 8));
      cabecera = 16;
    } else if (tam === 0) tam = fin - i;
    if (tam < cabecera || i + tam > fin) throw new Error('caja inválida');
    out.push({ tipo, inicio: i, tam, cabecera });
    i += tam;
  }
  return out;
}

const CONTENEDORES = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'udta', 'mvex']);

function corregir(moov, delta) {
  const recorrer = (inicio, fin) => {
    for (const c of cajas(moov, inicio, fin)) {
      const datos = c.inicio + c.cabecera;
      if (CONTENEDORES.has(c.tipo)) recorrer(datos, c.inicio + c.tam);
      else if (c.tipo === 'stco') {
        const n = moov.readUInt32BE(datos + 4);
        for (let k = 0; k < n; k++) {
          const p = datos + 8 + k * 4;
          moov.writeUInt32BE(moov.readUInt32BE(p) + delta, p);
        }
      } else if (c.tipo === 'co64') {
        const n = moov.readUInt32BE(datos + 4);
        for (let k = 0; k < n; k++) {
          const p = datos + 8 + k * 8;
          moov.writeBigUInt64BE(moov.readBigUInt64BE(p) + BigInt(delta), p);
        }
      }
    }
  };
  recorrer(0, moov.length);
}

export function faststart(buf) {
  try {
    const top = cajas(buf, 0, buf.length);
    const iMoov = top.findIndex((c) => c.tipo === 'moov');
    const iMdat = top.findIndex((c) => c.tipo === 'mdat');
    if (iMoov < 0 || iMdat < 0 || iMoov < iMdat) return buf;
    const caja = top[iMoov];
    const moov = Buffer.from(buf.subarray(caja.inicio, caja.inicio + caja.tam));
    corregir(moov, caja.tam);
    const partes = [];
    top.forEach((c, i) => {
      if (i === iMdat) partes.push(moov);
      if (i !== iMoov) partes.push(buf.subarray(c.inicio, c.inicio + c.tam));
    });
    const salida = Buffer.concat(partes);
    return salida.length === buf.length ? salida : buf;
  } catch {
    return buf;
  }
}

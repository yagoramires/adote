// "Pix copia e cola" estático (BR Code, padrão EMV do Banco Central), sem valor definido.

function campo(id: string, valor: string) {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no fim do BR Code. */
export function crc16(texto: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Nome e cidade: sem acento, maiúsculas, no tamanho máximo do padrão. */
function limpar(texto: string, max: number) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, max)
    .trim();
}

function cpfValido(d: string) {
  if (/^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** Chave no formato do DICT: celular "+55DDDNÚMERO", CPF/CNPJ só dígitos; e-mail e chave aleatória como vieram. */
export function chavePix(chave: string) {
  const c = chave.trim();
  if (c.includes("@") || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c)) return c;
  const d = c.replace(/\D/g, "");
  if (c.startsWith("+")) return `+${d}`;
  if (d.length === 13 && d.startsWith("55")) return `+${d}`;
  // 11 dígitos pode ser CPF ou celular: parênteses/espaço ou CPF inválido indicam celular
  if (d.length === 10 || (d.length === 11 && (/[()\s]/.test(c) || !cpfValido(d)))) return `+55${d}`;
  return d.length === 11 || d.length === 14 ? d : c;
}

export function pixCopiaECola({ chave, nome, cidade }: { chave: string; nome: string; cidade: string }) {
  const corpo =
    campo("00", "01") +
    campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chavePix(chave))) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("58", "BR") +
    campo("59", limpar(nome, 25) || "ADOTE") +
    campo("60", limpar(cidade, 15) || "BRASIL") +
    campo("62", campo("05", "***")) +
    "6304";
  return corpo + crc16(corpo);
}

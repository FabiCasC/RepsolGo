/**
 * Lectura del código QR de los comprobantes electrónicos de SUNAT.
 * Formato: RUC | TIPO | SERIE | NÚMERO | IGV | TOTAL | FECHA | TIPO DOC. ADQ. | N.° DOC. ADQ. | ...
 * Ejemplo: 20503840121|03|B001|00012345|9.15|60.00|2026-12-09|1|71234567|
 */

export interface BoletaSunat {
  ruc: string
  tipo: string        // 01 = factura, 03 = boleta
  serie: string
  numero: string
  igv: number
  total: number
  fecha: string       // dd/mm/aaaa
}

const TIPOS: Record<string, string> = { '01': 'Factura', '03': 'Boleta de venta' }

/** Puntos = total del comprobante × puntosPorSol (regla guardada en config/app) */
export function calcularPuntos(total: number, puntosPorSol = 1): number {
  return Math.max(0, Math.floor(total * puntosPorSol))
}

export function nombreTipo(tipo: string): string {
  return TIPOS[tipo] ?? 'Comprobante'
}

/** Identificador único del comprobante: evita que se canjee dos veces */
export function idBoleta(b: Pick<BoletaSunat, 'ruc' | 'tipo' | 'serie' | 'numero'>): string {
  return `${b.ruc}-${b.tipo}-${b.serie.toUpperCase()}-${String(Number(b.numero))}`
}

function normalizarFecha(valor: string): string {
  const v = (valor ?? '').trim()
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/)            // 2026-12-09
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  m = v.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/)          // 09/12/2026 o 09-12-2026
  if (m) return `${m[1]}/${m[2]}/${m[3]}`
  return new Date().toLocaleDateString('es-PE')
}

/** Devuelve los datos del comprobante o null si el QR no es de SUNAT */
export function parsearQrSunat(data: string): BoletaSunat | null {
  const partes = (data ?? '').split('|').map(p => p.trim())
  if (partes.length < 7) return null
  const [ruc, tipo, serie, numero, igv, total, fecha] = partes
  if (!/^\d{11}$/.test(ruc)) return null
  if (!/^\d{2}$/.test(tipo)) return null
  if (!/^[A-Z0-9]{4}$/i.test(serie)) return null
  if (!/^\d{1,8}$/.test(numero)) return null
  const totalNum = parseFloat(total)
  if (!isFinite(totalNum) || totalNum <= 0) return null
  return {
    ruc,
    tipo,
    serie: serie.toUpperCase(),
    numero,
    igv: parseFloat(igv) || 0,
    total: totalNum,
    fecha: normalizarFecha(fecha),
  }
}

/** Valida los datos ingresados a mano; devuelve un mensaje de error o null */
export function validarBoletaManual(b: { ruc: string; serie: string; numero: string; total: string }): string | null {
  if (!/^\d{11}$/.test(b.ruc.trim())) return 'El RUC debe tener 11 dígitos.'
  if (!/^[A-Z0-9]{4}$/i.test(b.serie.trim())) return 'La serie debe tener 4 caracteres (por ejemplo B001).'
  if (!/^\d{1,8}$/.test(b.numero.trim())) return 'El número debe tener solo dígitos (máximo 8).'
  const t = parseFloat(b.total.replace(',', '.'))
  if (!isFinite(t) || t <= 0) return 'Ingresa un monto total mayor a 0.'
  if (t > 5000) return 'El monto parece demasiado alto. Revisa el total de la boleta.'
  return null
}

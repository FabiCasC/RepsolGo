import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import * as FileSystem from 'expo-file-system/legacy'

export interface CargaReporte {
  grifoNombre?: string
  fecha?: string
  litros?: string
  monto?: string
  combustible?: string
  puntos?: number
  hora?: string
  boletaId?: string
  origen?: string
}

export interface CanjeReporte {
  fecha?: string
  nombre?: string
  puntos?: number
  grifoNombre?: string
}

interface DatosReporte {
  nombre: string
  email: string
  nivel?: string
  cargas: CargaReporte[]
  canjes?: CanjeReporte[]
  totalPuntos: number
  favCombustible: string
  prediccion?: string | null
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function htmlReporte(d: DatosReporte): string {
  const generado = new Date().toLocaleString('es-PE', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  const filas = d.cargas.map((c, i) => `
    <tr>
      <td class="num">${i + 1}</td>
      <td>${esc(c.fecha || '—')}${c.hora ? ` ${esc(c.hora)}` : ''}</td>
      <td>${esc(c.grifoNombre || 'Grifo Repsol')}${c.boletaId ? `<br><span style="color:#6B7280;font-size:10px">Boleta ${esc(c.boletaId.split('-').slice(2).join('-'))}</span>` : ''}</td>
      <td>${esc(c.combustible || '—')}</td>
      <td class="der">${esc(c.litros || '—')}</td>
      <td class="der">${esc(c.monto || '—')}</td>
      <td class="der pts">+${esc(c.puntos ?? 0)}</td>
    </tr>`).join('')

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8" />
<style>
  @page { margin: 28px 32px; }
  * { box-sizing: border-box; }
  body { font-family: Helvetica, Arial, sans-serif; color: #111827; font-size: 11px; margin: 0; }
  .top { background: #041E42; color: #fff; padding: 18px 20px; border-radius: 8px; }
  .top h1 { margin: 0; font-size: 20px; }
  .top h1 span { color: #FF8200; }
  .top p { margin: 4px 0 0; color: rgba(255,255,255,0.75); font-size: 11px; }
  .meta { display: flex; justify-content: space-between; margin: 14px 0; font-size: 11px; color: #374151; }
  .meta b { color: #111827; }
  .stats { display: flex; gap: 10px; margin-bottom: 16px; }
  .stat { flex: 1; border: 1px solid #E5E7EB; border-radius: 8px; padding: 10px; text-align: center; }
  .stat .v { font-size: 17px; font-weight: bold; color: #041E42; }
  .stat .v.o { color: #FF8200; }
  .stat .l { font-size: 10px; color: #6B7280; margin-top: 2px; }
  h2 { font-size: 13px; margin: 0 0 8px; color: #041E42; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #F3F4F6; color: #041E42; text-align: left; font-size: 10px; padding: 7px 6px; border-bottom: 2px solid #FF8200; }
  td { padding: 6px; border-bottom: 1px solid #E5E7EB; font-size: 10.5px; }
  tr:nth-child(even) td { background: #FAFAFA; }
  .der { text-align: right; }
  .num { color: #9CA3AF; width: 22px; }
  .pts { color: #FF8200; font-weight: bold; }
  tfoot td { font-weight: bold; border-top: 2px solid #041E42; background: #fff !important; }
  .vacio { text-align: center; color: #6B7280; padding: 24px; }
  .pie { margin-top: 18px; font-size: 9px; color: #9CA3AF; text-align: center; }
</style></head>
<body>
  <div class="top">
    <h1>Repsol<span>Go</span> · Historial de cargas</h1>
    <p>Reporte de cargas de combustible y puntos acumulados</p>
  </div>
  <div class="meta">
    <div><b>Cliente:</b> ${esc(d.nombre)}<br/><b>Correo:</b> ${esc(d.email)}${d.nivel ? `<br/><b>Nivel:</b> ${esc(d.nivel)}` : ''}</div>
    <div style="text-align:right"><b>Generado:</b><br/>${esc(generado)}</div>
  </div>
  <div class="stats">
    <div class="stat"><div class="v">${d.cargas.length}</div><div class="l">Cargas totales</div></div>
    <div class="stat"><div class="v o">${esc(d.totalPuntos)}</div><div class="l">Puntos ganados</div></div>
    <div class="stat"><div class="v">${esc(d.favCombustible)}</div><div class="l">Combustible favorito</div></div>
    ${d.prediccion ? `<div class="stat"><div class="v" style="font-size:12px">${esc(d.prediccion)}</div><div class="l">Próxima carga estimada</div></div>` : ''}
  </div>
  <h2>Detalle de cargas</h2>
  ${d.cargas.length === 0 ? '<div class="vacio">No hay cargas registradas.</div>' : `
  <table>
    <thead><tr><th>#</th><th>Fecha</th><th>Grifo</th><th>Combustible</th><th class="der">Litros</th><th class="der">Monto</th><th class="der">Puntos</th></tr></thead>
    <tbody>${filas}</tbody>
    <tfoot><tr><td colspan="6">Total de puntos</td><td class="der pts">+${esc(d.totalPuntos)}</td></tr></tfoot>
  </table>`}
  <h2>Puntos canjeados</h2>
  ${(d.canjes ?? []).length === 0 ? '<div class="vacio">Todavía no canjeas puntos.</div>' : `
  <table>
    <thead><tr><th>#</th><th>Fecha</th><th>Premio</th><th>Grifo</th><th class="der">Puntos</th></tr></thead>
    <tbody>${(d.canjes ?? []).map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.fecha)}</td><td>${esc(c.nombre)}</td><td>${esc(c.grifoNombre ?? 'App')}</td><td class="der" style="color:#E4002B">-${esc(c.puntos)}</td></tr>`).join('')}</tbody>
  </table>`}
  <div class="pie">Documento generado por la aplicación RepsolGo.</div>
</body></html>`
}

export const ReportesService = {
  /** Genera el PDF del historial de cargas y abre el menú para guardarlo o compartirlo. */
  async exportarHistorialCargasPDF(datos: DatosReporte): Promise<void> {
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('Compartir archivos no está disponible en este dispositivo.')
    }
    // expo-print guarda el PDF en una carpeta que expo-sharing no puede leer (sobre todo en Expo Go).
    // Por eso se pide en base64 y se escribe en la carpeta de la app, que sí es accesible.
    const { base64 } = await Print.printToFileAsync({ html: htmlReporte(datos), base64: true })
    if (!base64) throw new Error('No se pudo generar el contenido del PDF.')

    const carpeta = FileSystem.cacheDirectory ?? FileSystem.documentDirectory
    if (!carpeta) throw new Error('No se encontró una carpeta para guardar el PDF.')
    const fecha = new Date().toISOString().slice(0, 10)
    const destino = `${carpeta}Historial_cargas_RepsolGo_${fecha}.pdf`

    await FileSystem.writeAsStringAsync(destino, base64, {
      encoding: FileSystem.EncodingType.Base64,
    })
    await Sharing.shareAsync(destino, {
      mimeType: 'application/pdf',
      dialogTitle: 'Historial de cargas RepsolGo',
      UTI: 'com.adobe.pdf',
    })
  },
}

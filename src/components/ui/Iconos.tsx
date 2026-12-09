import React from 'react'
import Svg, { Path, Circle, Polyline, Line } from 'react-native-svg'

/** Iconos SVG de la app (sin emojis). Todos aceptan color y tamaño. */
interface P { color?: string; size?: number; relleno?: boolean }

export function IcoEstrella({ color = '#FF8200', size = 20, relleno = false }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={relleno ? color : 'none'}>
      <Path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  )
}
export function IcoCerrar({ color = '#6B7280', size = 18 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  )
}
export function IcoCheck({ color = '#16A34A', size = 16 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="20 6 9 17 4 12" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}
export function IcoInfo({ color = '#041E42', size = 18 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={1.8} />
      <Path d="M12 16v-4M12 8h.01" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  )
}
export function IcoFlechaAtras({ color = '#041E42', size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 18l-6-6 6-6" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}
export function IcoArbol({ color = '#16A34A', size = 28 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 22v-6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M12 2l-6 8h3l-4 6h14l-4-6h3l-6-8z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  )
}
export function IcoSol({ color = '#F59E0B', size = 28 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={1.8} />
      <Path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  )
}
export function IcoHoja({ color = '#22C55E', size = 28 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M11 20A7 7 0 019.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  )
}
export function IcoCorreo({ color = '#041E42', size = 18 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2z" stroke={color} strokeWidth={1.8} />
      <Path d="M22 6l-10 7L2 6" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  )
}
export function IcoUsuarios({ color = '#041E42', size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx="9" cy="7" r="4" stroke={color} strokeWidth={1.8} />
      <Path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  )
}
export function IcoEscanear({ color = '#FFFFFF', size = 26 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Line x1="7" y1="12" x2="17" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  )
}

// ─── Iconos del menú lateral ───
const trazo = (color: string) => ({ stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })
export function IcoMenu({ color = '#041E42', size = 22 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M3 6h18M3 12h18M3 18h18" {...trazo(color)} strokeWidth={2.2} /></Svg>
}
export function IcoMapa({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" {...trazo(color)} /><Circle cx="12" cy="10" r="3" {...trazo(color)} /></Svg>
}
export function IcoRuta({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="5" cy="6" r="2" {...trazo(color)} /><Circle cx="19" cy="18" r="2" {...trazo(color)} /><Path d="M5 8v5a3 3 0 003 3h9" {...trazo(color)} /></Svg>
}
export function IcoTrofeo({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4" {...trazo(color)} /></Svg>
}
export function IcoLista({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" {...trazo(color)} strokeWidth={2} /></Svg>
}
export function IcoDocumento({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" {...trazo(color)} /><Path d="M14 2v6h6M8 13h8M8 17h5" {...trazo(color)} /></Svg>
}
export function IcoCorazon({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z" {...trazo(color)} /></Svg>
}
export function IcoGrafico({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M3 3v18h18M7 15l4-4 3 3 5-6" {...trazo(color)} /></Svg>
}
export function IcoAlerta({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" {...trazo(color)} /><Path d="M12 9v4M12 17h.01" {...trazo(color)} strokeWidth={2} /></Svg>
}
export function IcoReloj({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="10" {...trazo(color)} /><Path d="M12 6v6l4 2" {...trazo(color)} /></Svg>
}
export function IcoDinero({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" {...trazo(color)} /></Svg>
}
export function IcoRegalo({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z" {...trazo(color)} /></Svg>
}
export function IcoUsuario({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" {...trazo(color)} /><Circle cx="12" cy="7" r="4" {...trazo(color)} /></Svg>
}
export function IcoAyuda({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="10" {...trazo(color)} /><Path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01" {...trazo(color)} /></Svg>
}
export function IcoSalir({ color = '#E4002B', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" {...trazo(color)} /></Svg>
}
export function IcoSurtidor({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M3 22V4a1 1 0 011-1h10a1 1 0 011 1v18M2 22h14M6 7h6M15 10h2a2 2 0 012 2v5a2 2 0 004 0V8l-3-3" {...trazo(color)} /></Svg>
}
export function IcoCamara({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" {...trazo(color)} /><Circle cx="12" cy="13" r="4" {...trazo(color)} /></Svg>
}
export function IcoLimpieza({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 2.7l5.7 5.6a8 8 0 11-11.4 0z" {...trazo(color)} /></Svg>
}
export function IcoSeguridad({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...trazo(color)} /></Svg>
}
export function IcoHerramienta({ color = '#041E42', size = 20 }: P) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.8-3.8a6 6 0 01-7.9 7.9l-6.9 6.9a2.1 2.1 0 01-3-3l6.9-6.9a6 6 0 017.9-7.9z" {...trazo(color)} /></Svg>
}

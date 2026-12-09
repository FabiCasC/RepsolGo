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

import React from 'react'
import { TouchableOpacity, Text, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { IcoFlechaAtras } from './Iconos'
import { Colors } from '../../constants/colors'

/** Flecha para volver a la pantalla anterior (o al perfil si no hay historial) */
export function BotonAtras({ claro = false, destino = '/(app)/perfil' }: { claro?: boolean; destino?: string }) {
  const router = useRouter()
  const color = claro ? Colors.white : Colors.navy
  return (
    <TouchableOpacity
      onPress={() => (router.canGoBack() ? router.back() : router.replace(destino as never))}
      style={styles.btn}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityLabel="Volver"
    >
      <IcoFlechaAtras color={color} size={22} />
      <Text style={[styles.txt, { color }]}>Volver</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginBottom: 8, marginLeft: -4 },
  txt: { fontSize: 14, fontWeight: '600', marginLeft: 2 },
})

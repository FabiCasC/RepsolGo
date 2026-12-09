import React from 'react'
import { TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from 'react-native'
import { useMenuStore } from '../../store/menu.store'
import { IcoMenu } from '../ui/Iconos'

/** Botón de tres líneas que abre el menú lateral */
export function BotonMenu({ claro = false, flotante = false, style }: { claro?: boolean; flotante?: boolean; style?: StyleProp<ViewStyle> }) {
  const abrir = useMenuStore(s => s.abrir)
  return (
    <TouchableOpacity
      onPress={abrir}
      style={[flotante ? styles.flotante : styles.inline, claro && !flotante && styles.claro, style]}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityLabel="Abrir menú"
    >
      <IcoMenu color={claro && !flotante ? '#FFFFFF' : '#041E42'} size={22} />
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  inline: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F4F6' },
  claro: { backgroundColor: 'rgba(255,255,255,0.15)' },
  flotante: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 5,
  },
})

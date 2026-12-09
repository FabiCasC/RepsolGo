import React, { useEffect, useMemo, useState } from 'react'
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native'
import * as Location from 'expo-location'
import { Colors } from '../../constants/colors'
import { FirestoreService } from '../../services/firestore.service'
import { IcoMapa } from '../ui/Iconos'
import type { Grifo } from '../../types'

const R = 6371000
function distancia(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const dLat = (b.latitude - a.latitude) * Math.PI / 180, dLng = (b.longitude - a.longitude) * Math.PI / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * Math.PI / 180) * Math.cos(b.latitude * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Lista de grifos Repsol (Firestore) ordenados por cercanía, con buscador por nombre, dirección o distrito */
export function SelectorGrifo({ seleccionado, onElegir, alto = 320 }: { seleccionado?: string | null; onElegir: (g: Grifo) => void; alto?: number }) {
  const [grifos, setGrifos] = useState<Grifo[]>([])
  const [yo, setYo] = useState<{ latitude: number; longitude: number } | null>(null)
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    FirestoreService.getGrifos().then(setGrifos).catch(() => {}).finally(() => setCargando(false))
    ;(async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (status !== 'granted') return
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        setYo({ latitude: loc.coords.latitude, longitude: loc.coords.longitude })
      } catch { /* sin ubicación: orden alfabético */ }
    })()
  }, [])

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return grifos
      .filter(g => !t || `${g.nombre} ${g.direccion} ${g.distrito}`.toLowerCase().includes(t))
      .map(g => ({ g, d: yo ? distancia(yo, g) : 0 }))
      .sort((a, b) => (yo ? a.d - b.d : a.g.nombre.localeCompare(b.g.nombre)))
      .slice(0, 30)
  }, [grifos, texto, yo])

  return (
    <View>
      <TextInput style={styles.buscar} value={texto} onChangeText={setTexto} placeholder="Buscar por nombre, avenida o distrito" placeholderTextColor={Colors.textMuted} />
      {cargando ? <ActivityIndicator color={Colors.orange} style={{ marginVertical: 20 }} /> : (
        <ScrollView style={{ maxHeight: alto }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {lista.map(({ g, d }) => (
            <TouchableOpacity key={g.id} style={[styles.fila, seleccionado === g.id && styles.filaOn]} onPress={() => onElegir(g)}>
              <IcoMapa color={seleccionado === g.id ? Colors.orange : Colors.navy} size={18} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nombre} numberOfLines={1}>{g.nombre}</Text>
                <Text style={styles.dir} numberOfLines={1}>{g.direccion}{g.distrito ? ` · ${g.distrito}` : ''}</Text>
              </View>
              {yo ? <Text style={styles.dist}>{d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}</Text> : null}
            </TouchableOpacity>
          ))}
          {lista.length === 0 && <Text style={styles.dir}>No hay grifos con ese nombre.</Text>}
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  buscar: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, color: Colors.textPrimary, marginBottom: 8, backgroundColor: Colors.white },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: Colors.border, borderRadius: 8 },
  filaOn: { backgroundColor: '#FFF7ED' },
  nombre: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  dir: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  dist: { fontSize: 12, fontWeight: '700', color: Colors.navy },
})

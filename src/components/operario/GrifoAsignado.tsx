import React, { useState } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native'
import * as Location from 'expo-location'
import { Colors } from '../../constants/colors'
import { PlacesService } from '../../services/places.service'
import type { Grifo } from '../../types'

interface Props {
  grifo: Grifo | null
  cargando: boolean
  onAsignar: (g: Grifo) => Promise<void>
}

/** Muestra el grifo del operario y permite elegirlo entre los más cercanos a su ubicación */
export function GrifoAsignado({ grifo, cargando, onAsignar }: Props) {
  const [eligiendo, setEligiendo] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [opciones, setOpciones] = useState<Grifo[]>([])

  async function abrirSelector() {
    setEligiendo(true)
    setBuscando(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Ubicación necesaria', 'Activa la ubicación para encontrar los grifos cercanos a ti.')
        setEligiendo(false)
        return
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const cercanos = await PlacesService.buscarGrifosCercanos({ latitude: loc.coords.latitude, longitude: loc.coords.longitude })
      setOpciones(cercanos.slice(0, 10))
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los grifos cercanos.')
      setEligiendo(false)
    } finally {
      setBuscando(false)
    }
  }

  async function elegir(g: Grifo) {
    try {
      await onAsignar(g)
      setEligiendo(false)
    } catch {
      Alert.alert('Error', 'No se pudo asignar el grifo.')
    }
  }

  if (cargando) return <ActivityIndicator color={Colors.orange} style={{ marginVertical: 12 }} />

  if (eligiendo) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>Elige el grifo donde trabajas</Text>
        {buscando ? (
          <ActivityIndicator color={Colors.orange} style={{ marginVertical: 16 }} />
        ) : (
          <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled>
            {opciones.map(g => (
              <TouchableOpacity key={g.id} style={styles.opcion} onPress={() => elegir(g)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nombre} numberOfLines={1}>{g.nombre}</Text>
                  <Text style={styles.dir} numberOfLines={1}>{g.direccion}</Text>
                </View>
                <Text style={styles.dist}>{g.distancia}</Text>
              </TouchableOpacity>
            ))}
            {opciones.length === 0 && <Text style={styles.dir}>No se encontraron grifos cercanos.</Text>}
          </ScrollView>
        )}
        <TouchableOpacity onPress={() => setEligiendo(false)} style={{ marginTop: 8 }}>
          <Text style={styles.link}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Tu grifo</Text>
      {grifo ? (
        <>
          <Text style={styles.nombre}>{grifo.nombre}</Text>
          <Text style={styles.dir}>{grifo.direccion}{grifo.distrito ? ` · ${grifo.distrito}` : ''}</Text>
        </>
      ) : (
        <Text style={styles.dir}>Aún no tienes un grifo asignado.</Text>
      )}
      <TouchableOpacity onPress={abrirSelector} style={{ marginTop: 8 }}>
        <Text style={styles.link}>{grifo ? 'Cambiar grifo' : 'Elegir mi grifo'}</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.white, borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: Colors.border, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  nombre: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  dir: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  dist: { fontSize: 12, fontWeight: '700', color: Colors.navy, marginLeft: 8 },
  opcion: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  link: { color: Colors.orange, fontSize: 14, fontWeight: '700' },
})

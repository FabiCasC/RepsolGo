import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { FirestoreService } from '../../src/services/firestore.service'
import { CatalogoService } from '../../src/services/catalogo.service'
import { useAuthStore } from '../../src/store/auth.store'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'
import type { Combustible } from '../../src/types'

/** El operario registra el precio por galón de cada combustible de su grifo (grifos/{id}.precios) */
export default function PreciosScreen() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const { grifo, cargando, recargar } = useGrifoOperario()
  const [combustibles, setCombustibles] = useState<Combustible[]>([])
  const [valores, setValores] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    CatalogoService.combustibles().then(setCombustibles).catch(() => {})
  }, [])

  useEffect(() => {
    if (!grifo) return
    const inicial: Record<string, string> = {}
    for (const id of grifo.combustibles ?? []) {
      inicial[id] = grifo.precios?.[id] ? grifo.precios[id].toFixed(2) : ''
    }
    setValores(inicial)
  }, [grifo])

  async function guardar() {
    if (!grifo || !user) return
    const precios: Record<string, number> = {}
    for (const [id, txt] of Object.entries(valores)) {
      if (!txt.trim()) continue
      const n = parseFloat(txt.replace(',', '.'))
      if (isNaN(n) || n <= 0 || n > 100) {
        Alert.alert('Precio inválido', `Revisa el precio de ${combustibles.find(c => c.id === id)?.nombre ?? id}.`)
        return
      }
      precios[id] = Math.round(n * 100) / 100
    }
    setGuardando(true)
    try {
      await FirestoreService.actualizarPreciosGrifo(grifo.id, precios, user.id)
      await recargar()
      Alert.alert('Precios actualizados', 'Los clientes ya ven los nuevos precios en el mapa.')
    } catch {
      Alert.alert('Error', 'No se pudieron guardar los precios.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}><Text style={styles.back}>‹ Volver</Text></TouchableOpacity>
        <Text style={styles.title}>Precios del grifo</Text>
        <Text style={styles.sub}>{grifo?.nombre ?? 'Sin grifo asignado'}</Text>
      </View>
      {cargando ? (
        <ActivityIndicator color={Colors.orange} style={{ marginTop: 40 }} />
      ) : !grifo ? (
        <Text style={styles.vacio}>Primero elige tu grifo en la pestaña Turno.</Text>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Text style={styles.hint}>Precio por galón en soles. Deja vacío lo que no quieras publicar.</Text>
          {(grifo.combustibles ?? []).map(id => (
            <View key={id} style={styles.row}>
              <Text style={styles.label}>{combustibles.find(c => c.id === id)?.nombre ?? id}</Text>
              <TextInput
                style={styles.input}
                value={valores[id] ?? ''}
                onChangeText={t => setValores(v => ({ ...v, [id]: t }))}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textMuted}
                maxLength={6}
              />
            </View>
          ))}
          {(grifo.combustibles ?? []).length === 0 && (
            <Text style={styles.vacio}>Este grifo no tiene combustibles registrados.</Text>
          )}
          <Button label={guardando ? 'Guardando...' : 'Guardar precios'} onPress={guardar} fullWidth style={{ marginTop: 20 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  back: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginBottom: 6 },
  title: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  hint: { fontSize: 13, color: Colors.textSecondary, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 10 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  input: { width: 90, fontSize: 16, fontWeight: '700', color: Colors.navy, textAlign: 'right', paddingVertical: 6 },
  vacio: { textAlign: 'center', color: Colors.textSecondary, marginTop: 40, paddingHorizontal: 30 },
})

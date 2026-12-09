import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, TouchableOpacity, Switch } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { CatalogoService } from '../../src/services/catalogo.service'
import { useAuthStore } from '../../src/store/auth.store'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'
import type { Combustible } from '../../src/types'

const COLAS = [0, 5, 10, 15, 20, 30]

/** Disponibilidad en tiempo real: combustibles agotados, cola y un aviso para los clientes */
export default function EstadoGrifo() {
  const user = useAuthStore(s => s.user)
  const { grifo, cargando, recargar } = useGrifoOperario()
  const [catalogo, setCatalogo] = useState<Combustible[]>([])
  const [sinStock, setSinStock] = useState<string[]>([])
  const [cola, setCola] = useState(0)
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => { CatalogoService.combustibles().then(setCatalogo).catch(() => {}) }, [])
  useEffect(() => {
    if (!grifo?.estadoActual) return
    setSinStock(grifo.estadoActual.sinStock ?? [])
    setCola(grifo.estadoActual.colaMinutos ?? 0)
    setAviso(grifo.estadoActual.aviso ?? '')
  }, [grifo])

  const vende = grifo?.combustibles?.length ? catalogo.filter(c => grifo.combustibles.includes(c.id)) : catalogo
  const actualizado = grifo?.estadoActual?.actualizadoEn?.toDate?.()

  async function publicar() {
    if (!grifo || !user) return
    setGuardando(true)
    try {
      await FirestoreService.reportarEstadoGrifo(grifo.id, user.id, { sinStock, colaMinutos: cola, aviso: aviso.trim() })
      await recargar()
      Alert.alert('Estado publicado', 'Los clientes ya lo ven al tocar tu grifo en el mapa.')
    } catch (e) {
      console.error(e)
      Alert.alert('Error', 'No se pudo publicar. Revisa tu conexión.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotonMenu claro />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Estado del grifo</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {actualizado ? `Última actualización: ${actualizado.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}` : grifo?.nombre ?? ''}
            </Text>
          </View>
        </View>
      </View>
      {cargando ? <ActivityIndicator color={Colors.orange} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.seccion}>Combustibles disponibles ahora</Text>
          {vende.map(c => {
            const hay = !sinStock.includes(c.id)
            return (
              <View key={c.id} style={styles.row}>
                <Text style={[styles.label, !hay && { color: Colors.red }]}>{c.nombre}</Text>
                <Text style={[styles.estado, { color: hay ? '#15803D' : Colors.red }]}>{hay ? 'Hay' : 'Agotado'}</Text>
                <Switch
                  value={hay}
                  onValueChange={v => setSinStock(s => v ? s.filter(x => x !== c.id) : [...s, c.id])}
                  trackColor={{ true: Colors.green, false: Colors.red }}
                  thumbColor={Colors.white}
                />
              </View>
            )
          })}

          <Text style={styles.seccion}>Tiempo de espera (cola)</Text>
          <View style={styles.chips}>
            {COLAS.map(m => (
              <TouchableOpacity key={m} style={[styles.chip, cola === m && styles.chipOn]} onPress={() => setCola(m)}>
                <Text style={[styles.chipTxt, cola === m && { color: Colors.white }]}>{m === 0 ? 'Sin cola' : m === 30 ? '30+ min' : `${m} min`}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.seccion}>Aviso para los clientes (opcional)</Text>
          <TextInput
            style={styles.input}
            value={aviso}
            onChangeText={setAviso}
            placeholder="Ej. Surtidor 3 en mantenimiento"
            placeholderTextColor={Colors.textMuted}
            maxLength={80}
          />
          <Button label={guardando ? 'Publicando...' : 'Publicar estado'} onPress={publicar} fullWidth style={{ marginTop: 18 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  title: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  seccion: { fontSize: 12, fontWeight: '800', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.white, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 8 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  estado: { fontSize: 12, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.white },
  chipOn: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  chipTxt: { fontSize: 13, fontWeight: '700', color: Colors.navy },
  input: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary },
})

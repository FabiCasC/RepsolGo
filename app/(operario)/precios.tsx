import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, Switch } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { CatalogoService } from '../../src/services/catalogo.service'
import { useAuthStore } from '../../src/store/auth.store'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'
import type { Combustible } from '../../src/types'

/**
 * El operario mantiene la ficha de su grifo: qué combustibles vende, el precio por galón
 * y el horario de atención. Es lo que ven los clientes en el Mapa y en Viaje.
 */
export default function PreciosScreen() {
  const user = useAuthStore(s => s.user)
  const { grifo, cargando, recargar } = useGrifoOperario()
  const [catalogo, setCatalogo] = useState<Combustible[]>([])
  const [vende, setVende] = useState<Record<string, boolean>>({})
  const [valores, setValores] = useState<Record<string, string>>({})
  const [h24, setH24] = useState(false)
  const [abre, setAbre] = useState('06:00')
  const [cierra, setCierra] = useState('23:00')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => { CatalogoService.combustibles().then(setCatalogo).catch(() => {}) }, [])

  useEffect(() => {
    if (!grifo) return
    const v: Record<string, boolean> = {}, p: Record<string, string> = {}
    for (const id of grifo.combustibles ?? []) v[id] = true
    for (const [id, precio] of Object.entries(grifo.precios ?? {})) { v[id] = true; p[id] = precio.toFixed(2) }
    setVende(v); setValores(p)
    setH24(!!grifo.abierto24h)
    const m = (grifo.horario ?? '').match(/(\d{1,2}:\d{2})\s*[-–a]+\s*(\d{1,2}:\d{2})/)
    if (m) { setAbre(m[1]); setCierra(m[2]) }
  }, [grifo])

  async function guardar() {
    if (!grifo || !user) return
    const combustibles = catalogo.filter(c => vende[c.id]).map(c => c.id)
    if (combustibles.length === 0) { Alert.alert('Combustibles', 'Marca al menos un combustible que venda tu grifo.'); return }
    const precios: Record<string, number> = {}
    for (const id of combustibles) {
      const txt = (valores[id] ?? '').trim()
      if (!txt) continue
      const n = parseFloat(txt.replace(',', '.'))
      if (isNaN(n) || n <= 0 || n > 100) {
        Alert.alert('Precio inválido', `Revisa el precio de ${catalogo.find(c => c.id === id)?.nombre ?? id}.`)
        return
      }
      precios[id] = Math.round(n * 100) / 100
    }
    const horaOk = (h: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h)
    if (!h24 && (!horaOk(abre) || !horaOk(cierra))) { Alert.alert('Horario', 'Usa el formato 06:00 y 23:00.'); return }
    setGuardando(true)
    try {
      await FirestoreService.actualizarPreciosGrifo(grifo.id, precios, user.id, {
        combustibles,
        abierto24h: h24,
        horario: h24 ? '24 horas' : `${abre} – ${cierra}`,
      })
      await recargar()
      Alert.alert('Grifo actualizado', 'Los clientes ya ven los combustibles, precios y horario en el mapa.')
    } catch (e) {
      console.error(e)
      Alert.alert('Error', 'No se pudo guardar. Verifica que este sea tu grifo asignado.')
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
            <Text style={styles.title}>Precios y horario</Text>
            <Text style={styles.sub} numberOfLines={1}>{grifo?.nombre ?? 'Sin grifo asignado'}</Text>
          </View>
        </View>
      </View>
      {cargando ? <ActivityIndicator color={Colors.orange} style={{ marginTop: 40 }} /> : !grifo ? (
        <Text style={styles.vacio}>Primero elige tu grifo en "Mi turno".</Text>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.seccion}>Combustibles y precio por galón</Text>
          {catalogo.map(c => (
            <View key={c.id} style={[styles.row, !vende[c.id] && { opacity: 0.6 }]}>
              <Switch
                value={!!vende[c.id]}
                onValueChange={v => setVende(x => ({ ...x, [c.id]: v }))}
                trackColor={{ true: Colors.orange, false: Colors.border }}
                thumbColor={Colors.white}
              />
              <Text style={styles.label}>{c.nombre}</Text>
              <Text style={styles.soles}>S/</Text>
              <TextInput
                style={styles.input}
                value={valores[c.id] ?? ''}
                onChangeText={t => setValores(v => ({ ...v, [c.id]: t }))}
                editable={!!vende[c.id]}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textMuted}
                maxLength={6}
              />
            </View>
          ))}

          <Text style={styles.seccion}>Horario de atención</Text>
          <View style={styles.row}>
            <Switch value={h24} onValueChange={setH24} trackColor={{ true: Colors.green, false: Colors.border }} thumbColor={Colors.white} />
            <Text style={styles.label}>Abierto las 24 horas</Text>
          </View>
          {!h24 && (
            <View style={[styles.row, { gap: 8 }]}>
              <Text style={styles.label}>Abre</Text>
              <TextInput style={styles.input} value={abre} onChangeText={setAbre} placeholder="06:00" maxLength={5} keyboardType="numbers-and-punctuation" />
              <Text style={styles.label}>Cierra</Text>
              <TextInput style={styles.input} value={cierra} onChangeText={setCierra} placeholder="23:00" maxLength={5} keyboardType="numbers-and-punctuation" />
            </View>
          )}
          <Button label={guardando ? 'Guardando...' : 'Guardar cambios'} onPress={guardar} fullWidth style={{ marginTop: 20 }} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.white, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  soles: { fontSize: 14, color: Colors.textSecondary },
  input: { width: 74, fontSize: 16, fontWeight: '700', color: Colors.navy, textAlign: 'right', paddingVertical: 6 },
  vacio: { textAlign: 'center', color: Colors.textSecondary, marginTop: 40, paddingHorizontal: 30 },
})

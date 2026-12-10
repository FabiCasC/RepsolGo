import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, TouchableOpacity, Switch } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { CatalogoService, ofertaDeGrifo } from '../../src/services/catalogo.service'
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
  const [precios, setPrecios] = useState<Record<string, string>>({})
  const [h24, setH24] = useState(false)
  const [abre, setAbre] = useState('06:00')
  const [cierra, setCierra] = useState('23:00')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => { CatalogoService.combustibles().then(setCatalogo).catch(() => {}) }, [])
  useEffect(() => {
    if (!grifo) return
    if (grifo.estadoActual) {
      setSinStock(grifo.estadoActual.sinStock ?? [])
      setCola(grifo.estadoActual.colaMinutos ?? 0)
      setAviso(grifo.estadoActual.aviso ?? '')
    }
    const p: Record<string, string> = {}
    for (const o of ofertaDeGrifo(grifo, catalogo)) if (o.precio) p[o.id] = o.precio.toFixed(2)
    setPrecios(p)
    setH24(!!grifo.abierto24h)
    const m = (grifo.horario ?? '').match(/(\d{1,2}:\d{2})\s*[-–a]+\s*(\d{1,2}:\d{2})/)
    if (m) { setAbre(m[1]); setCierra(m[2]) }
  }, [grifo, catalogo])

  const vende = catalogo
  const actualizado = grifo?.estadoActual?.actualizadoEn?.toDate?.()

  async function publicar() {
    if (!grifo || !user) return
    const nuevosPrecios: Record<string, number> = {}
    for (const c of vende) {
      const txt = (precios[c.id] ?? '').trim()
      if (!txt) continue
      const n = parseFloat(txt.replace(',', '.'))
      if (isNaN(n) || n <= 0 || n > 100) { Alert.alert('Precio inválido', `Revisa el precio de ${c.nombre}.`); return }
      nuevosPrecios[c.id] = Math.round(n * 100) / 100
    }
    const horaOk = (h: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h)
    if (!h24 && (!horaOk(abre) || !horaOk(cierra))) { Alert.alert('Horario', 'Usa el formato 06:00 y 23:00.'); return }
    setGuardando(true)
    try {
      await FirestoreService.actualizarPreciosGrifo(grifo.id, nuevosPrecios, user.id, {
        combustibles: Object.keys(nuevosPrecios),
        abierto24h: h24,
        horario: h24 ? '24 horas' : `${abre} – ${cierra}`,
      })
      await FirestoreService.reportarEstadoGrifo(grifo.id, user.id, { sinStock, colaMinutos: cola, aviso: aviso.trim() })
      await recargar()
      Alert.alert('Grifo actualizado', 'Los clientes ya ven el horario, los precios, la disponibilidad y la cola al tocar tu grifo.')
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
            <Text style={styles.title}>Mi grifo</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {actualizado ? `Última actualización: ${actualizado.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}` : grifo?.nombre ?? ''}
            </Text>
          </View>
        </View>
      </View>
      {cargando ? <ActivityIndicator color={Colors.orange} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.seccion}>Horario de atención</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Abierto las 24 horas</Text>
            <Switch value={h24} onValueChange={setH24} trackColor={{ true: Colors.green, false: Colors.border }} thumbColor={Colors.white} />
          </View>
          {!h24 && (
            <View style={styles.row}>
              <Text style={styles.label}>Abre</Text>
              <TextInput style={styles.hora} value={abre} onChangeText={setAbre} placeholder="06:00" maxLength={5} />
              <Text style={styles.label}>Cierra</Text>
              <TextInput style={styles.hora} value={cierra} onChangeText={setCierra} placeholder="23:00" maxLength={5} />
            </View>
          )}

          <Text style={styles.seccion}>Combustibles: disponibilidad y precio por galón</Text>
          <Text style={styles.ayuda}>Deja vacío el precio de los combustibles que tu grifo no vende.</Text>
          {vende.map(c => {
            const hay = !sinStock.includes(c.id)
            return (
              <View key={c.id} style={styles.row}>
                <Text style={[styles.label, !hay && { color: Colors.red }]}>{c.nombre}</Text>
                <Text style={styles.soles}>S/</Text>
                <TextInput
                  style={styles.precio}
                  value={precios[c.id] ?? ''}
                  onChangeText={t => setPrecios(p => ({ ...p, [c.id]: t }))}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={Colors.textMuted}
                  maxLength={6}
                />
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
          <Button label={guardando ? 'Publicando...' : 'Publicar cambios'} onPress={publicar} fullWidth style={{ marginTop: 18 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  ayuda: { fontSize: 12, color: Colors.textSecondary, marginBottom: 8 },
  soles: { fontSize: 13, color: Colors.textSecondary },
  precio: { width: 62, fontSize: 15, fontWeight: '700', color: Colors.navy, textAlign: 'right', paddingVertical: 4 },
  hora: { width: 64, fontSize: 15, fontWeight: '700', color: Colors.navy, textAlign: 'center', borderBottomWidth: 1.5, borderBottomColor: Colors.border, paddingVertical: 4 },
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

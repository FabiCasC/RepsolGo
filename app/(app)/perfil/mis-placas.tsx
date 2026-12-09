import React, { useCallback, useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../../src/constants/colors'
import { Button } from '../../../src/components/ui/Button'
import { BotonAtras } from '../../../src/components/ui/BotonAtras'
import { IcoCerrar } from '../../../src/components/ui/Iconos'
import { useAuthStore } from '../../../src/store/auth.store'
import { normalizarPlaca } from '../../../src/services/firestore.service'
import { PlacasService } from '../../../src/services/grupo.service'

/** Placas del cliente: el operario las busca para acreditarle puntos en el grifo */
export default function MisPlacasScreen() {
  const user = useAuthStore(s => s.user)
  const [placas, setPlacas] = useState<{ placa: string; alias?: string }[]>([])
  const [cargando, setCargando] = useState(true)
  const [placa, setPlaca] = useState('')
  const [alias, setAlias] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    if (!user) return
    try { setPlacas(await PlacasService.misPlacas(user.id)) } catch { /* sin conexión */ }
    setCargando(false)
  }, [user])
  useEffect(() => { cargar() }, [cargar])

  async function agregar() {
    if (!user) return
    const p = normalizarPlaca(placa)
    if (!p) { Alert.alert('Placa no válida', 'Usa el formato ABC-123.'); return }
    setGuardando(true)
    try {
      await PlacasService.registrar(p, user.id, user.nombre, alias, user.grupoId ?? null)
      setPlaca(''); setAlias('')
      cargar()
    } catch (e: any) {
      Alert.alert('No se pudo registrar', e?.message === 'PLACA_DE_OTRO' ? 'Esa placa ya está registrada por otra persona.' : 'Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  function quitar(p: string) {
    Alert.alert('Quitar vehículo', `¿Quitar la placa ${p}? El operario ya no podrá encontrarla.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: async () => { await PlacasService.eliminar(p).catch(() => {}); cargar() } },
    ])
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <BotonAtras claro />
        <Text style={styles.titulo}>Mis vehículos</Text>
        <Text style={styles.sub}>Al cargar, dile tu placa al operario y te acredita los puntos.</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={styles.card}>
          <TextInput style={styles.input} value={placa} onChangeText={setPlaca} placeholder="Placa (ABC-123)" autoCapitalize="characters" maxLength={7} placeholderTextColor={Colors.textMuted} />
          <TextInput style={styles.input} value={alias} onChangeText={setAlias} placeholder="Alias (ej. Auto de papá)" placeholderTextColor={Colors.textMuted} />
          <Button label={guardando ? 'Guardando...' : 'Agregar vehículo'} onPress={agregar} fullWidth />
        </View>
        {cargando ? <ActivityIndicator color={Colors.orange} /> : placas.length === 0 ? (
          <Text style={styles.vacio}>Aún no registras vehículos.</Text>
        ) : placas.map(p => (
          <View key={p.placa} style={styles.fila}>
            <View style={styles.placa}><Text style={styles.placaTxt}>{p.placa}</Text></View>
            <Text style={styles.alias}>{p.alias || 'Sin alias'}</Text>
            <TouchableOpacity onPress={() => quitar(p.placa)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><IcoCerrar size={18} /></TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  titulo: { color: Colors.white, fontSize: 22, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 4 },
  card: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: Colors.border },
  input: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary, marginBottom: 12 },
  vacio: { textAlign: 'center', color: Colors.textSecondary, marginTop: 20 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.white, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: Colors.border },
  placa: { backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: Colors.navy, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  placaTxt: { fontWeight: '800', color: Colors.navy, letterSpacing: 1 },
  alias: { flex: 1, fontSize: 14, color: Colors.textPrimary },
})

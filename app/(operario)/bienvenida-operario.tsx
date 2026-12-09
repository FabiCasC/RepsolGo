import React, { useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { doc, updateDoc, serverTimestamp } from '@firebase/firestore'
import { db } from '../../src/lib/firebase'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { SelectorGrifo } from '../../src/components/operario/SelectorGrifo'
import { TURNOS, type TurnoId } from '../../src/constants/turnos'
import { useAuthStore } from '../../src/store/auth.store'
import type { Grifo } from '../../src/types'

/** Primera vez del operario: elige el grifo donde trabaja y su turno asignado */
export default function BienvenidaOperario() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const [grifo, setGrifo] = useState<Grifo | null>(null)
  const [turno, setTurno] = useState<TurnoId | null>(user?.turnoAsignado ?? null)
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    if (!user) return
    if (!grifo && !user.grifoId) { Alert.alert('Grifo', 'Elige el grifo donde trabajas.'); return }
    if (!turno) { Alert.alert('Turno', 'Elige tu turno asignado.'); return }
    setGuardando(true)
    try {
      const datos = {
        grifoId: grifo?.id ?? user.grifoId,
        grifoNombre: grifo?.nombre ?? user.grifoNombre ?? null,
        turnoAsignado: turno,
      }
      await updateDoc(doc(db, 'users', user.id), { ...datos, updatedAt: serverTimestamp() })
      useAuthStore.setState({ user: { ...user, ...datos, grifoNombre: datos.grifoNombre ?? undefined } })
      router.replace('/(operario)/resumen')
    } catch {
      Alert.alert('Error', 'No se pudo guardar. Revisa tu conexión.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.titulo}>Bienvenido, {user?.nombre?.split(' ')[0]}</Text>
        <Text style={styles.sub}>Antes de empezar, cuéntanos dónde trabajas. Lo usaremos para tus acreditaciones, precios, incidencias y turnos.</Text>

        <Text style={styles.seccion}>1. Tu grifo</Text>
        <View style={styles.card}>
          <SelectorGrifo seleccionado={grifo?.id ?? user?.grifoId} onElegir={setGrifo} alto={300} />
        </View>
        {grifo && <Text style={styles.elegido}>Elegiste: {grifo.nombre}</Text>}

        <Text style={styles.seccion}>2. Tu turno asignado</Text>
        <View style={styles.turnos}>
          {(Object.keys(TURNOS) as TurnoId[]).map(t => (
            <TouchableOpacity key={t} style={[styles.turno, turno === t && styles.turnoOn]} onPress={() => setTurno(t)}>
              <Text style={[styles.turnoTxt, turno === t && { color: Colors.white }]}>{TURNOS[t].label}</Text>
              <Text style={[styles.turnoHora, turno === t && { color: 'rgba(255,255,255,0.85)' }]}>{TURNOS[t].horario}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Button label={guardando ? 'Guardando...' : 'Comenzar'} onPress={guardar} fullWidth style={{ marginTop: 24 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  titulo: { fontSize: 24, fontWeight: '800', color: Colors.navy },
  sub: { fontSize: 14, color: Colors.textSecondary, marginTop: 6, lineHeight: 20 },
  seccion: { fontSize: 13, fontWeight: '800', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 22, marginBottom: 8 },
  card: { backgroundColor: Colors.white, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: Colors.border },
  elegido: { marginTop: 8, fontSize: 13, fontWeight: '700', color: Colors.orange },
  turnos: { flexDirection: 'row', gap: 8 },
  turno: { flex: 1, backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  turnoOn: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  turnoTxt: { fontSize: 15, fontWeight: '800', color: Colors.navy },
  turnoHora: { fontSize: 11, color: Colors.textSecondary, marginTop: 4 },
})

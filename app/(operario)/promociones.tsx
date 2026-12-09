import React, { useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'
import { IcoCerrar, IcoRegalo } from '../../src/components/ui/Iconos'
import type { Promocion } from '../../src/types'

const VIGENCIAS = [
  { label: 'Hasta hoy', dias: 0 },
  { label: '3 días', dias: 3 },
  { label: '1 semana', dias: 7 },
  { label: '1 mes', dias: 30 },
]
function finDeDia(dias: number) {
  const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(23, 59, 59, 0); return d.getTime()
}

/** Promociones activas del grifo, visibles para los clientes en la ficha del grifo */
export default function Promociones() {
  const { grifo, cargando, recargar } = useGrifoOperario()
  const [titulo, setTitulo] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [vigencia, setVigencia] = useState(0)
  const [guardando, setGuardando] = useState(false)

  const vigentes = (grifo?.promociones ?? []).filter(p => p.hasta > Date.now())

  async function guardar(lista: Promocion[]) {
    if (!grifo) return
    setGuardando(true)
    try {
      await FirestoreService.guardarPromociones(grifo.id, lista)
      await recargar()
    } catch (e) {
      console.error(e)
      Alert.alert('Error', 'No se pudo guardar la promoción.')
    } finally {
      setGuardando(false)
    }
  }

  async function agregar() {
    if (titulo.trim().length < 3) { Alert.alert('Promoción', 'Escribe un título, por ejemplo "Lavado a mitad de precio".'); return }
    const nueva: Promocion = {
      id: Date.now().toString(36),
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      hasta: finDeDia(VIGENCIAS[vigencia].dias),
    }
    await guardar([...vigentes, nueva])
    setTitulo(''); setDescripcion('')
    Alert.alert('Promoción publicada', 'Los clientes la ven al tocar tu grifo en el mapa.')
  }

  function quitar(p: Promocion) {
    Alert.alert('Quitar promoción', `¿Quitar "${p.titulo}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => guardar(vigentes.filter(x => x.id !== p.id)) },
    ])
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotonMenu claro />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Promociones</Text>
            <Text style={styles.sub} numberOfLines={1}>{grifo?.nombre ?? ''}</Text>
          </View>
        </View>
      </View>
      {cargando ? <ActivityIndicator color={Colors.orange} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.seccion}>Activas ahora</Text>
          {vigentes.length === 0 && <Text style={styles.vacio}>Tu grifo no tiene promociones activas.</Text>}
          {vigentes.map(p => (
            <View key={p.id} style={styles.promo}>
              <IcoRegalo color={Colors.orange} size={22} />
              <View style={{ flex: 1 }}>
                <Text style={styles.promoTitulo}>{p.titulo}</Text>
                {p.descripcion ? <Text style={styles.promoDesc}>{p.descripcion}</Text> : null}
                <Text style={styles.promoHasta}>Hasta el {new Date(p.hasta).toLocaleDateString('es-PE')}</Text>
              </View>
              <TouchableOpacity onPress={() => quitar(p)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><IcoCerrar size={18} /></TouchableOpacity>
            </View>
          ))}

          <Text style={styles.seccion}>Nueva promoción</Text>
          <View style={styles.card}>
            <TextInput style={styles.input} value={titulo} onChangeText={setTitulo} placeholder="Título (ej. 2x1 en café Repshop)" placeholderTextColor={Colors.textMuted} maxLength={50} />
            <TextInput style={[styles.input, { minHeight: 70 }]} value={descripcion} onChangeText={setDescripcion} placeholder="Detalle (opcional)" placeholderTextColor={Colors.textMuted} multiline maxLength={140} />
            <View style={styles.chips}>
              {VIGENCIAS.map((v, i) => (
                <TouchableOpacity key={v.label} style={[styles.chip, vigencia === i && styles.chipOn]} onPress={() => setVigencia(i)}>
                  <Text style={[styles.chipTxt, vigencia === i && { color: Colors.white }]}>{v.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Button label={guardando ? 'Guardando...' : 'Publicar promoción'} onPress={agregar} fullWidth />
          </View>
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
  vacio: { color: Colors.textSecondary, fontSize: 13 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF7ED', borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1.5, borderColor: '#FED7AA' },
  promoTitulo: { fontSize: 15, fontWeight: '800', color: Colors.navy },
  promoDesc: { fontSize: 13, color: Colors.textPrimary, marginTop: 2 },
  promoHasta: { fontSize: 11, color: Colors.textSecondary, marginTop: 4 },
  card: { backgroundColor: Colors.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: Colors.border },
  input: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, color: Colors.textPrimary, marginBottom: 10, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: Colors.border },
  chipOn: { backgroundColor: Colors.navy, borderColor: Colors.navy },
  chipTxt: { fontSize: 13, fontWeight: '700', color: Colors.navy },
})

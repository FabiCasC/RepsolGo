import React, { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
} from 'react-native'
import { Colors } from '../../constants/colors'
import type { Grifo } from '../../types'
import { IcoEstrella, IcoAlerta, IcoRegalo, IcoReloj } from '../ui/Iconos'
import { FirestoreService } from '../../services/firestore.service'
import { CatalogoService, ofertaDeGrifo } from '../../services/catalogo.service'
import type { Combustible } from '../../types'

// Nombres cortos de los combustibles del catálogo (colección combustibles)
const NOMBRES_COMBUSTIBLE: Record<string, string> = {
  G84: '84', G90: '90', G95: '95', G97: '97', G98: '98', DB5: 'Diésel', GLP: 'GLP', GNV: 'GNV',
}

interface GrifoBottomSheetProps {
  grifo: Grifo | null
  onClose: () => void
  onToggleFavorito: (id: string) => void
  onComoLlegar?: (grifo: Grifo) => void
}

export function GrifoBottomSheet({ grifo: grifoBase, onClose, onToggleFavorito, onComoLlegar }: GrifoBottomSheetProps) {
  const translateY = useRef(new Animated.Value(300)).current
  // Datos en vivo del grifo (estado reportado por el operario, promociones, precios)
  const [vivo, setVivo] = useState<Partial<Grifo> | null>(null)
  const [catalogo, setCatalogo] = useState<Combustible[]>([])
  useEffect(() => { CatalogoService.combustibles().then(setCatalogo).catch(() => {}) }, [])
  useEffect(() => {
    setVivo(null)
    if (!grifoBase?.id) return
    return FirestoreService.escucharGrifo(grifoBase.id, g => setVivo(g))
  }, [grifoBase?.id])
  const grifo = grifoBase ? { ...grifoBase, ...(vivo ?? {}), distancia: grifoBase.distancia, esFavorito: grifoBase.esFavorito } as Grifo : null
  const estado = grifo?.estadoActual
  const haceMin = estado?.actualizadoEn?.toMillis ? Math.max(0, Math.round((Date.now() - estado.actualizadoEn.toMillis()) / 60000)) : null
  const promos = (grifo?.promociones ?? []).filter(p => p.hasta > Date.now())

  useEffect(() => {
    if (grifoBase) {
      Animated.spring(translateY, {
        toValue: 0,
        tension: 80,
        friction: 10,
        useNativeDriver: true,
      }).start()
    } else {
      Animated.timing(translateY, {
        toValue: 300,
        duration: 250,
        useNativeDriver: true,
      }).start()
    }
  }, [grifoBase, translateY])

  if (!grifo) return null

  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }] }]}>
      <View style={styles.handle} />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.nombre}>{grifo.nombre}</Text>
          <Text style={styles.direccion}>{grifo.direccion}</Text>
          <View style={styles.badges}>
            {grifo.abierto24h && (
              <View style={styles.badgeAbierto}>
                <View style={styles.dot} />
                <Text style={styles.badgeText}>Abierto 24h</Text>
              </View>
            )}
            <View style={styles.badgeDistancia}>
              <Text style={styles.badgeText}>{grifo.distancia}</Text>
            </View>
          </View>
        </View>
        <TouchableOpacity onPress={() => onToggleFavorito(grifo.id)} style={styles.starBtn}>
          <IcoEstrella size={26} relleno={!!grifo.esFavorito} color={grifo.esFavorito ? '#FF8200' : '#9CA3AF'} />
        </TouchableOpacity>
      </View>

      {estado && haceMin !== null && haceMin <= 240 && (
        <View style={styles.vivo}>
          <View style={styles.vivoFila}>
            <IcoReloj color={estado.colaMinutos ? '#B45309' : '#15803D'} size={16} />
            <Text style={styles.vivoTxt}>{estado.colaMinutos ? `Cola de unos ${estado.colaMinutos} min` : 'Sin cola'}</Text>
          </View>
          {estado.sinStock?.length ? (
            <View style={styles.vivoFila}>
              <IcoAlerta color={Colors.red} size={16} />
              <Text style={[styles.vivoTxt, { color: Colors.red }]}>Agotado: {estado.sinStock.map(id => NOMBRES_COMBUSTIBLE[id] ?? id).join(', ')}</Text>
            </View>
          ) : null}
          {estado.aviso ? <Text style={styles.vivoAviso}>{estado.aviso}</Text> : null}
          <Text style={styles.vivoHace}>Reportado por el operario {haceMin === 0 ? 'ahora' : `hace ${haceMin} min`}</Text>
        </View>
      )}

      {promos.map(p => (
        <View key={p.id} style={styles.promo}>
          <IcoRegalo color={Colors.orange} size={18} />
          <View style={{ flex: 1 }}>
            <Text style={styles.promoTitulo}>{p.titulo}</Text>
            {p.descripcion ? <Text style={styles.promoDesc}>{p.descripcion}</Text> : null}
          </View>
        </View>
      ))}

      <View style={styles.precios}>
        <Text style={styles.preciosTitle}>Precios</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {ofertaDeGrifo(grifo, catalogo).map(o => {
            const agotado = estado?.sinStock?.includes(o.id)
            return (
              <View key={o.id} style={[styles.precioCard, agotado && { opacity: 0.5 }]}>
                <Text style={styles.precioTipo}>{NOMBRES_COMBUSTIBLE[o.id] ?? o.nombre}</Text>
                <Text style={styles.precioValor}>{agotado ? 'Agotado' : o.precio ? `S/${o.precio.toFixed(2)}` : '—'}</Text>
                {o.referencial && !agotado ? <Text style={styles.precioRef}>referencial</Text> : null}
              </View>
            )
          })}
          <View style={styles.precioCard}>
            <Text style={styles.precioTipo}>Horario</Text>
            <Text style={[styles.precioValor, styles.tiempoValor]}>{grifo.abierto24h ? '24 h' : (grifo.horario || 'No registrado')}</Text>
          </View>
        </ScrollView>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.btnPrimary}
          activeOpacity={0.85}
          onPress={() => onComoLlegar?.(grifo)}
        >
          <Text style={styles.btnPrimaryText}>Cómo llegar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnClose} onPress={onClose} activeOpacity={0.8}>
          <Text style={styles.btnCloseText}>Cerrar</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  precioRef: { fontSize: 9, color: '#9CA3AF', marginTop: 1 },
  vivo: { backgroundColor: '#F0FDF4', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#BBF7D0', gap: 4 },
  vivoFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vivoTxt: { fontSize: 14, fontWeight: '700', color: '#15803D' },
  vivoAviso: { fontSize: 13, color: Colors.textPrimary },
  vivoHace: { fontSize: 11, color: Colors.textSecondary },
  promo: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#FFF7ED', borderRadius: 12, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#FED7AA' },
  promoTitulo: { fontSize: 14, fontWeight: '800', color: Colors.navy },
  promoDesc: { fontSize: 12, color: Colors.textPrimary, marginTop: 1 },
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 34,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerLeft: {
    flex: 1,
  },
  nombre: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  direccion: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  badges: {
    flexDirection: 'row',
    gap: 8,
  },
  badgeAbierto: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.green,
  },
  badgeDistancia: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
  },
  starBtn: {
    padding: 8,
    marginLeft: 8,
  },
  star: {
    fontSize: 28,
    color: Colors.textMuted,
  },
  starActive: {
    color: Colors.orange,
  },
  precios: {
    marginBottom: 16,
  },
  preciosTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  precioCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    marginRight: 10,
    alignItems: 'center',
    minWidth: 80,
  },
  precioTipo: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  precioValor: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tiempoValor: {
    color: Colors.green,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: Colors.orange,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '600',
  },
  btnClose: {
    width: 80,
    backgroundColor: Colors.surface,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  btnCloseText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
})

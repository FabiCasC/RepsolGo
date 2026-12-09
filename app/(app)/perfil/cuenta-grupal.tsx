import React, { useCallback, useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Alert, RefreshControl,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Colors } from '../../../src/constants/colors'
import { Button } from '../../../src/components/ui/Button'
import { BotonAtras } from '../../../src/components/ui/BotonAtras'
import { IcoCorreo, IcoUsuarios, IcoCerrar, IcoCheck } from '../../../src/components/ui/Iconos'
import { useAuthStore } from '../../../src/store/auth.store'
import { GrupoService, type Grupo, type Invitacion, type ResumenMiembro, type TipoGrupo } from '../../../src/services/grupo.service'
import { sendInvitationEmail } from '../../../src/services/email.service'

const TIPOS: { id: TipoGrupo; label: string }[] = [
  { id: 'familia', label: 'Familia' },
  { id: 'empresa', label: 'Empresa' },
  { id: 'otro', label: 'Otro' },
]
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const soles = (n: number) => `S/ ${n.toFixed(2)}`

export default function CuentaGrupalScreen() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [grupo, setGrupo] = useState<Grupo | null>(null)
  const [invitaciones, setInvitaciones] = useState<Invitacion[]>([])
  const [resumen, setResumen] = useState<ResumenMiembro[]>([])
  const [abierto, setAbierto] = useState<string | null>(null)

  // Crear grupo
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<TipoGrupo>('familia')
  const [creando, setCreando] = useState(false)
  // Invitar
  const [emailInv, setEmailInv] = useState('')
  const [invitando, setInvitando] = useState(false)

  const esAdmin = !!grupo && grupo.adminUid === user?.id

  const cargar = useCallback(async () => {
    if (!user) return
    try {
      let g: Grupo | null = null
      if (user.grupoId) {
        g = await GrupoService.verificarPertenencia(user.id, user.grupoId)
        if (!g) useAuthStore.setState({ user: { ...user, grupoId: undefined, rolGrupo: undefined } })
      }
      setGrupo(g)
      if (g && g.adminUid === user.id) setResumen(await GrupoService.resumenMiembros(g))
      else setResumen([])
      setInvitaciones(g ? [] : await GrupoService.misInvitaciones(user.email))
    } catch (e) {
      console.error('[CuentaGrupal]', e)
      Alert.alert('Error', 'No se pudo cargar tu cuenta grupal.')
    } finally {
      setCargando(false)
      setRefrescando(false)
    }
  }, [user])

  useEffect(() => { cargar() }, [cargar])

  async function crear() {
    if (!user || !nombre.trim()) {
      Alert.alert('Nombre requerido', 'Ponle un nombre a tu grupo.')
      return
    }
    setCreando(true)
    try {
      const id = await GrupoService.crearGrupo({ uid: user.id, nombre: user.nombre, email: user.email }, nombre, tipo)
      useAuthStore.setState({ user: { ...user, grupoId: id, rolGrupo: 'admin' } })
      setNombre('')
    } catch {
      Alert.alert('Error', 'No se pudo crear el grupo.')
    } finally {
      setCreando(false)
    }
  }

  async function invitar() {
    if (!grupo || !user) return
    const email = emailInv.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) { Alert.alert('Correo no válido', 'Escribe un correo electrónico válido.'); return }
    if (Object.values(grupo.miembrosInfo).some(m => m.email === email)) { Alert.alert('Ya es miembro', 'Esa persona ya está en tu grupo.'); return }
    setInvitando(true)
    try {
      await GrupoService.invitar(grupo, user.nombre, email)
      let correoEnviado = true
      try { await sendInvitationEmail(email, user.nombre, grupo.nombre, TIPOS.find(t => t.id === grupo.tipo)?.label ?? 'Grupo') }
      catch (e) { correoEnviado = false; console.warn('[Invitación] correo no enviado', e) }
      setEmailInv('')
      Alert.alert(
        'Invitación enviada',
        correoEnviado
          ? `Enviamos un correo a ${email}. Cuando entre a RepsolGo con ese correo verá tu invitación.`
          : `La invitación quedó registrada, pero el correo no se pudo enviar. Cuando ${email} entre a RepsolGo verá la invitación igual.`,
      )
      cargar()
    } catch (e) {
      console.error(e)
      Alert.alert('Error', 'No se pudo registrar la invitación.')
    } finally {
      setInvitando(false)
    }
  }

  async function aceptar(inv: Invitacion) {
    if (!user) return
    try {
      await GrupoService.aceptar(inv, { uid: user.id, nombre: user.nombre, email: user.email })
      useAuthStore.setState({ user: { ...user, grupoId: inv.grupoId, rolGrupo: 'miembro' } })
      Alert.alert('Te uniste al grupo', `Ahora eres parte de "${inv.grupoNombre}".`)
    } catch (e) {
      console.error(e)
      Alert.alert('Error', 'No se pudo aceptar la invitación.')
    }
  }

  async function rechazar(inv: Invitacion) {
    await GrupoService.rechazar(inv).catch(() => {})
    setInvitaciones(l => l.filter(i => i.id !== inv.id))
  }

  function salir() {
    if (!grupo || !user) return
    Alert.alert('Salir del grupo', `¿Salir de "${grupo.nombre}"? El administrador ya no verá tus cargas.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: async () => {
        await GrupoService.salir(grupo.id, user.id)
        useAuthStore.setState({ user: { ...user, grupoId: undefined, rolGrupo: undefined } })
        setGrupo(null)
        cargar()
      } },
    ])
  }

  function quitar(m: ResumenMiembro) {
    if (!grupo) return
    Alert.alert('Quitar miembro', `¿Quitar a ${m.nombre} del grupo?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: async () => { await GrupoService.quitarMiembro(grupo.id, m.uid); cargar() } },
    ])
  }

  async function cancelarInv(email: string) {
    if (!grupo) return
    await GrupoService.cancelarInvitacion(grupo.id, email).catch(() => {})
    cargar()
  }

  const totales = resumen.reduce((t, m) => ({
    puntos: t.puntos + m.puntos, cargas: t.cargas + m.cargasMes, gasto: t.gasto + m.gastoMes,
  }), { puntos: 0, cargas: 0, gasto: 0 })
  const pendientes = grupo ? Object.values(grupo.invitados ?? {}) as { email?: string }[] : []

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <BotonAtras claro />
        <Text style={styles.titulo}>Cuenta grupal</Text>
        <Text style={styles.sub}>
          {grupo ? `${grupo.nombre} · ${TIPOS.find(t => t.id === grupo.tipo)?.label ?? ''}` : 'Comparte RepsolGo con tu familia o tu empresa'}
        </Text>
        {grupo && (
          <View style={[styles.rolBadge, esAdmin && styles.rolAdmin]}>
            <Text style={styles.rolTxt}>{esAdmin ? 'Administrador' : `Miembro · admin: ${grupo.adminNombre}`}</Text>
          </View>
        )}
      </View>

      {cargando ? (
        <ActivityIndicator color={Colors.orange} size="large" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar() }} tintColor={Colors.orange} />}
        >
          {/* ─── Sin grupo: invitaciones y crear ─── */}
          {!grupo && (
            <>
              {invitaciones.map(inv => (
                <View key={inv.id} style={styles.invCard}>
                  <View style={styles.filaIcono}>
                    <IcoCorreo color={Colors.orange} />
                    <Text style={styles.invTitulo}>Tienes una invitación</Text>
                  </View>
                  <Text style={styles.invTexto}>
                    <Text style={{ fontWeight: '700' }}>{inv.deNombre}</Text> te invitó a pertenecer a su grupo
                    <Text style={{ fontWeight: '700' }}> "{inv.grupoNombre}"</Text>. Si aceptas, podrá ver tus cargas y tus puntos.
                  </Text>
                  <View style={styles.filaBotones}>
                    <TouchableOpacity style={styles.btnSec} onPress={() => rechazar(inv)}><Text style={styles.btnSecTxt}>Rechazar</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.btnPri} onPress={() => aceptar(inv)}><Text style={styles.btnPriTxt}>Aceptar</Text></TouchableOpacity>
                  </View>
                </View>
              ))}

              <View style={styles.card}>
                <Text style={styles.cardTitulo}>Crear un grupo</Text>
                <Text style={styles.cardSub}>Serás el administrador: invitas a otras personas por correo y ves sus cargas, puntos y estadísticas.</Text>
                <TextInput
                  style={styles.input} value={nombre} onChangeText={setNombre}
                  placeholder="Nombre (ej. Familia Castro, Transportes Lima)" placeholderTextColor={Colors.textMuted}
                />
                <View style={styles.chips}>
                  {TIPOS.map(t => (
                    <TouchableOpacity key={t.id} style={[styles.chip, tipo === t.id && styles.chipOn]} onPress={() => setTipo(t.id)}>
                      <Text style={[styles.chipTxt, tipo === t.id && styles.chipTxtOn]}>{t.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Button label={creando ? 'Creando...' : 'Crear grupo'} onPress={crear} fullWidth />
              </View>
            </>
          )}

          {/* ─── Admin: invitar, totales y miembros ─── */}
          {grupo && esAdmin && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitulo}>Invitar por correo</Text>
                <View style={styles.inputFila}>
                  <IcoCorreo color={Colors.textMuted} />
                  <TextInput
                    style={styles.inputFlex} value={emailInv} onChangeText={setEmailInv}
                    placeholder="correo@ejemplo.com" placeholderTextColor={Colors.textMuted}
                    keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
                  />
                </View>
                <Button label={invitando ? 'Enviando...' : 'Enviar invitación'} onPress={invitar} fullWidth />
                {pendientes.length > 0 && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.mini}>Invitaciones pendientes</Text>
                    {pendientes.map(p => (
                      <View key={p.email} style={styles.pendiente}>
                        <Text style={styles.pendienteTxt}>{p.email}</Text>
                        <TouchableOpacity onPress={() => p.email && cancelarInv(p.email)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <IcoCerrar size={16} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.totales}>
                <View style={styles.total}><Text style={styles.totalNum}>{resumen.length}</Text><Text style={styles.totalLbl}>miembros</Text></View>
                <View style={styles.total}><Text style={styles.totalNum}>{totales.cargas}</Text><Text style={styles.totalLbl}>cargas del mes</Text></View>
                <View style={styles.total}><Text style={styles.totalNum}>{soles(totales.gasto)}</Text><Text style={styles.totalLbl}>gasto del mes</Text></View>
                <View style={styles.total}><Text style={styles.totalNum}>{totales.puntos.toLocaleString('es-PE')}</Text><Text style={styles.totalLbl}>puntos</Text></View>
              </View>

              <Text style={styles.seccion}>Miembros</Text>
              {resumen.map(m => (
                <View key={m.uid} style={styles.card}>
                  <TouchableOpacity style={styles.miembroFila} onPress={() => setAbierto(a => (a === m.uid ? null : m.uid))} activeOpacity={0.8}>
                    <View style={styles.avatar}><Text style={styles.avatarTxt}>{m.nombre.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miembroNombre}>{m.nombre}{m.esAdmin ? ' (tú)' : ''}</Text>
                      <Text style={styles.miembroSub}>{m.nivel} · {m.puntos.toLocaleString('es-PE')} pts · {m.cargasMes} cargas este mes</Text>
                    </View>
                    <Text style={styles.chevron}>{abierto === m.uid ? '−' : '+'}</Text>
                  </TouchableOpacity>
                  {abierto === m.uid && (
                    <View style={styles.detalle}>
                      <Text style={styles.mini}>{m.email}</Text>
                      <View style={styles.statsFila}>
                        <Text style={styles.stat}>Gasto del mes: <Text style={styles.statB}>{soles(m.gastoMes)}</Text></Text>
                        <Text style={styles.stat}>Cargas totales: <Text style={styles.statB}>{m.cargasTotal}</Text></Text>
                      </View>
                      <Text style={[styles.mini, { marginTop: 8 }]}>Últimas cargas</Text>
                      {m.cargas.length === 0 && <Text style={styles.vacio}>Todavía no registra cargas.</Text>}
                      {m.cargas.slice(0, 5).map(c => (
                        <View key={c.id} style={styles.cargaFila}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.cargaGrifo} numberOfLines={1}>{c.grifoNombre}</Text>
                            <Text style={styles.cargaSub}>{c.fecha} · {c.combustible} · {c.monto}</Text>
                          </View>
                          <Text style={styles.cargaPts}>+{c.puntos}</Text>
                        </View>
                      ))}
                      {!m.esAdmin && (
                        <TouchableOpacity onPress={() => quitar(m)} style={{ marginTop: 10 }}>
                          <Text style={styles.quitar}>Quitar del grupo</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              ))}
            </>
          )}

          {/* ─── Miembro ─── */}
          {grupo && !esAdmin && (
            <View style={styles.card}>
              <View style={styles.filaIcono}>
                <IcoUsuarios color={Colors.navy} />
                <Text style={styles.cardTitulo}>Integrantes</Text>
              </View>
              {grupo.miembros.map(uid => (
                <View key={uid} style={styles.integrante}>
                  <IcoCheck size={14} />
                  <Text style={styles.integranteTxt}>{grupo.miembrosInfo[uid]?.nombre ?? 'Miembro'}{uid === grupo.adminUid ? ' · Administrador' : ''}{uid === user?.id ? ' (tú)' : ''}</Text>
                </View>
              ))}
              <Text style={[styles.cardSub, { marginTop: 10 }]}>El administrador puede ver tus cargas y tus puntos para llevar el control del grupo.</Text>
              <TouchableOpacity onPress={salir} style={{ marginTop: 12 }}><Text style={styles.quitar}>Salir del grupo</Text></TouchableOpacity>
            </View>
          )}

          <TouchableOpacity style={styles.atajo} onPress={() => router.push('/(app)/perfil/mis-placas')}>
            <Text style={styles.atajoTxt}>Mis vehículos (placas)</Text>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  titulo: { color: Colors.white, fontSize: 22, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 4 },
  rolBadge: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  rolAdmin: { backgroundColor: Colors.orange },
  rolTxt: { color: Colors.white, fontSize: 12, fontWeight: '700' },
  card: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: Colors.border },
  cardTitulo: { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 6 },
  cardSub: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18, marginBottom: 12 },
  input: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary, marginBottom: 12 },
  inputFila: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 12, marginBottom: 12 },
  inputFlex: { flex: 1, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: Colors.border },
  chipOn: { backgroundColor: Colors.orange, borderColor: Colors.orange },
  chipTxt: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  chipTxtOn: { color: Colors.white },
  invCard: { backgroundColor: '#FFF7ED', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1.5, borderColor: '#FED7AA' },
  filaIcono: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  invTitulo: { fontSize: 15, fontWeight: '800', color: Colors.navy },
  invTexto: { fontSize: 14, color: Colors.textPrimary, lineHeight: 20 },
  filaBotones: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btnPri: { flex: 1, backgroundColor: Colors.orange, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  btnPriTxt: { color: Colors.white, fontWeight: '700' },
  btnSec: { flex: 1, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingVertical: 11, alignItems: 'center', backgroundColor: Colors.white },
  btnSecTxt: { color: Colors.textPrimary, fontWeight: '700' },
  mini: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  pendiente: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  pendienteTxt: { fontSize: 13, color: Colors.textPrimary },
  totales: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  total: { flexGrow: 1, flexBasis: '45%', backgroundColor: Colors.navy, borderRadius: 14, padding: 12 },
  totalNum: { color: Colors.white, fontSize: 18, fontWeight: '800' },
  totalLbl: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  seccion: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, marginTop: 4 },
  miembroFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.orange, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: Colors.white, fontWeight: '800' },
  miembroNombre: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  miembroSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  chevron: { fontSize: 22, color: Colors.orange, fontWeight: '700' },
  detalle: { marginTop: 12, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  statsFila: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  stat: { fontSize: 12, color: Colors.textSecondary },
  statB: { fontWeight: '800', color: Colors.navy },
  vacio: { fontSize: 12, color: Colors.textMuted, marginTop: 4 },
  cargaFila: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  cargaGrifo: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  cargaSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  cargaPts: { fontSize: 13, fontWeight: '800', color: Colors.green },
  quitar: { color: Colors.red, fontWeight: '700', fontSize: 14 },
  integrante: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  integranteTxt: { fontSize: 14, color: Colors.textPrimary },
  atajo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: Colors.white, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border },
  atajoTxt: { fontSize: 15, fontWeight: '700', color: Colors.navy },
})

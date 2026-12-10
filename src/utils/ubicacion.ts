import * as Location from 'expo-location'

/**
 * Ubicación rápida: usa la última posición conocida (si tiene menos de 2 minutos) y, si no hay,
 * pide una nueva con un límite de 6 segundos para no dejar la pantalla esperando.
 */
export async function ubicacionRapida(): Promise<{ coords: { latitude: number; longitude: number } }> {
  const ultima = await Location.getLastKnownPositionAsync({ maxAge: 120000 }).catch(() => null)
  if (ultima) return ultima
  const actual = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
  const limite = new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('UBICACION_LENTA')), 6000))
  try {
    return await Promise.race([actual, limite])
  } catch {
    const cualquiera = await Location.getLastKnownPositionAsync().catch(() => null)
    if (cualquiera) return cualquiera
    return await actual
  }
}

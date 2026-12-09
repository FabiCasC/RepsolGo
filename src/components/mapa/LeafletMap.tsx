import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { StyleProp, View, ViewStyle, StyleSheet } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'

/**
 * Mapa gratuito: Leaflet + teselas de OpenStreetMap (CARTO) dentro de un WebView.
 * No necesita API key ni facturación y funciona en Expo Go.
 */

export interface PuntoMapa { latitude: number; longitude: number }
export interface MarcadorMapa extends PuntoMapa { id: string; selected?: boolean; abierto24h?: boolean }

export interface LeafletMapHandle {
  centrarEn: (p: PuntoMapa, zoom?: number) => void
}

interface Props {
  markers?: MarcadorMapa[]
  usuario?: PuntoMapa | null
  /** Ruta codificada (polilínea, mismo formato que OSRM y Google) */
  ruta?: string | null
  origen?: PuntoMapa | null
  destino?: PuntoMapa | null
  centro?: PuntoMapa
  zoom?: number
  /** Ajusta la vista para que se vean todos los marcadores / la ruta */
  ajustar?: boolean
  interactivo?: boolean
  onMarkerPress?: (id: string) => void
  onMapPress?: () => void
  style?: StyleProp<ViewStyle>
}

const LIMA: PuntoMapa = { latitude: -12.0464, longitude: -77.0428 }

function construirHtml(centro: PuntoMapa, zoom: number, interactivo: boolean): string {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; background: #E5E7EB; }
  .pin { width: 26px; height: 26px; border-radius: 13px; background: #FF8200; border: 2px solid #fff;
         color: #fff; font: bold 12px Arial, sans-serif; display: flex; align-items: center; justify-content: center;
         box-shadow: 0 2px 4px rgba(0,0,0,.35); }
  .pin.sel { background: #041E42; transform: scale(1.25); }
  .pin.h24 { box-shadow: 0 0 0 3px #22C55E, 0 2px 4px rgba(0,0,0,.35); }
  .yo { width: 16px; height: 16px; border-radius: 8px; background: #2563EB; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(37,99,235,.25); }
  .ab { width: 24px; height: 24px; border-radius: 12px; color: #fff; font: bold 12px Arial; display: flex;
        align-items: center; justify-content: center; border: 2px solid #fff; box-shadow: 0 2px 4px rgba(0,0,0,.35); }
  .leaflet-control-attribution { font-size: 9px; }
</style></head><body><div id="map"></div>
<script>
  var interactivo = ${interactivo ? 'true' : 'false'};
  var map = L.map('map', {
    zoomControl: false, attributionControl: true,
    dragging: interactivo, touchZoom: interactivo, doubleClickZoom: interactivo,
    scrollWheelZoom: interactivo, boxZoom: interactivo, keyboard: interactivo, tap: interactivo
  }).setView([${centro.latitude}, ${centro.longitude}], ${zoom});
  // Mapas base gratuitos y sin API key: Esri World Street Map y, si falla, OpenStreetMap
  var base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19, attribution: 'Tiles &copy; Esri &middot; &copy; OpenStreetMap'
  }).addTo(map);
  var errores = 0, cambiado = false;
  base.on('tileerror', function () {
    errores++;
    if (errores > 4 && !cambiado) {
      cambiado = true;
      map.removeLayer(base);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; OpenStreetMap'
      }).addTo(map);
    }
  });

  var capa = L.layerGroup().addTo(map);
  function enviar(msg) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  map.on('click', function () { enviar({ tipo: 'mapa' }); });

  // Decodifica una polilínea (algoritmo de Google, usado también por OSRM)
  function decodificar(str) {
    var idx = 0, lat = 0, lng = 0, coords = [];
    while (idx < str.length) {
      var b, shift = 0, result = 0;
      do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      shift = 0; result = 0;
      do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      coords.push([lat / 1e5, lng / 1e5]);
    }
    return coords;
  }

  window.setData = function (d) {
    capa.clearLayers();
    var limites = [];
    (d.markers || []).forEach(function (m) {
      var clase = 'pin' + (m.selected ? ' sel' : '') + (m.abierto24h ? ' h24' : '');
      var icono = L.divIcon({ className: '', html: '<div class="' + clase + '">R</div>', iconSize: [26, 26], iconAnchor: [13, 13] });
      var mk = L.marker([m.latitude, m.longitude], { icon: icono }).addTo(capa);
      mk.on('click', function (e) { L.DomEvent.stopPropagation(e); enviar({ tipo: 'marker', id: m.id }); });
      limites.push([m.latitude, m.longitude]);
    });
    if (d.usuario) {
      L.marker([d.usuario.latitude, d.usuario.longitude], {
        icon: L.divIcon({ className: '', html: '<div class="yo"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }),
        interactive: false
      }).addTo(capa);
    }
    if (d.ruta) {
      var pts = decodificar(d.ruta);
      L.polyline(pts, { color: '#1F6FEB', weight: 5, opacity: 0.9 }).addTo(capa);
      limites = limites.concat(pts);
    }
    if (d.origen) {
      L.marker([d.origen.latitude, d.origen.longitude], { icon: L.divIcon({ className: '', html: '<div class="ab" style="background:#041E42">A</div>', iconSize: [24, 24], iconAnchor: [12, 12] }), interactive: false }).addTo(capa);
      limites.push([d.origen.latitude, d.origen.longitude]);
    }
    if (d.destino) {
      L.marker([d.destino.latitude, d.destino.longitude], { icon: L.divIcon({ className: '', html: '<div class="ab" style="background:#FF8200">R</div>', iconSize: [24, 24], iconAnchor: [12, 12] }), interactive: false }).addTo(capa);
      limites.push([d.destino.latitude, d.destino.longitude]);
    }
    if (d.ajustar && limites.length > 1) {
      map.fitBounds(limites, { padding: [30, 30], maxZoom: 16 });
    } else if (d.ajustar && limites.length === 1) {
      map.setView(limites[0], 15);
    }
  };
  window.centrarEn = function (lat, lng, zoom) { map.setView([lat, lng], zoom || map.getZoom(), { animate: true }); };
  enviar({ tipo: 'listo' });
</script></body></html>`
}

export const LeafletMap = forwardRef<LeafletMapHandle, Props>(function LeafletMap(
  { markers = [], usuario = null, ruta = null, origen = null, destino = null, centro = LIMA, zoom = 13,
    ajustar = false, interactivo = true, onMarkerPress, onMapPress, style },
  ref,
) {
  const webRef = useRef<WebView>(null)
  const [listo, setListo] = useState(false)
  // El HTML se genera una sola vez; los datos se envían después sin recargar el mapa
  const html = useMemo(() => construirHtml(centro, zoom, interactivo), []) // eslint-disable-line react-hooks/exhaustive-deps

  const datos = JSON.stringify({ markers, usuario, ruta, origen, destino, ajustar })

  useEffect(() => {
    if (listo) webRef.current?.injectJavaScript(`window.setData(${datos}); true;`)
  }, [datos, listo])

  useImperativeHandle(ref, () => ({
    centrarEn: (p, z) => webRef.current?.injectJavaScript(`window.centrarEn(${p.latitude}, ${p.longitude}, ${z ?? 15}); true;`),
  }))

  function onMessage(e: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(e.nativeEvent.data)
      if (msg.tipo === 'listo') setListo(true)
      else if (msg.tipo === 'marker') onMarkerPress?.(msg.id)
      else if (msg.tipo === 'mapa') onMapPress?.()
    } catch {}
  }

  return (
    <View style={[styles.contenedor, style]} pointerEvents={interactivo ? 'auto' : 'none'}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={styles.web}
      />
    </View>
  )
})

const styles = StyleSheet.create({
  contenedor: { overflow: 'hidden', backgroundColor: '#E5E7EB' },
  web: { flex: 1, backgroundColor: 'transparent' },
})

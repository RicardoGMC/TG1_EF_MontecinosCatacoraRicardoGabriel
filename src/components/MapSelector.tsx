'use client'

import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect } from 'react'

const icon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41]
})

function LocationMarker({ position, setPosition }: { position: any, setPosition: any }) {
  useMapEvents({
    click(e) {
      setPosition(e.latlng)
    },
  })

  return position === null ? null : (
    <Marker position={position} icon={icon}></Marker>
  )
}

export default function MapSelector({ latitud, longitud, onSelect }: { latitud: string|number, longitud: string|number, onSelect: (lat: number, lng: number) => void }) {
  const defaultPos = { lat: -16.5, lng: -68.15 } // Configurable default center
  
  const posNum = latitud && longitud 
    ? { lat: parseFloat(latitud.toString()), lng: parseFloat(longitud.toString()) } 
    : defaultPos

  const isValidPos = latitud && longitud && !isNaN(posNum.lat) && !isNaN(posNum.lng)
  const pos = isValidPos ? posNum : defaultPos

  const setPos = (latlng: any) => {
    onSelect(latlng.lat, latlng.lng)
  }

  return (
    <div className="h-64 rounded-xl overflow-hidden shadow-inner border border-outline-variant/20 z-0">
      <MapContainer center={pos} zoom={13} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <LocationMarker position={isValidPos ? pos : null} setPosition={setPos} />
      </MapContainer>
    </div>
  )
}

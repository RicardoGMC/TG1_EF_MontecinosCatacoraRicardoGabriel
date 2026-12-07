'use client'

import React, { useState } from 'react'
import { sanitizeGeneralText } from '@/lib/validation'

export interface DefectoVehiculo {
  zona_id: string
  zona_nombre: string
  tipo_defecto: string
  nota: string
}

interface ZonaBlueprint {
  id: string
  nombre: string
  cx: number
  cy: number
}

const ZONAS_AUTO: ZonaBlueprint[] = [
  { id: 'parachoques_del', nombre: 'Parachoques Delantero', cx: 160, cy: 28 },
  { id: 'faro_del_izq', nombre: 'Faro Delantero Izquierdo', cx: 92, cy: 44 },
  { id: 'faro_del_der', nombre: 'Faro Delantero Derecho', cx: 228, cy: 44 },
  { id: 'capo', nombre: 'Capó / Cofre', cx: 160, cy: 86 },
  { id: 'guardafango_del_izq', nombre: 'Guardafango Del. Izquierdo', cx: 68, cy: 96 },
  { id: 'guardafango_del_der', nombre: 'Guardafango Del. Derecho', cx: 252, cy: 96 },
  { id: 'parabrisas_del', nombre: 'Parabrisas Delantero', cx: 160, cy: 142 },
  { id: 'espejo_izq', nombre: 'Espejo Retrovisor Izquierdo', cx: 52, cy: 156 },
  { id: 'espejo_der', nombre: 'Espejo Retrovisor Derecho', cx: 268, cy: 156 },
  { id: 'puerta_del_izq', nombre: 'Puerta Delantera Izquierda', cx: 72, cy: 196 },
  { id: 'puerta_del_der', nombre: 'Puerta Delantera Derecha', cx: 248, cy: 196 },
  { id: 'techo', nombre: 'Techo / Cabina', cx: 160, cy: 215 },
  { id: 'puerta_tras_izq', nombre: 'Puerta / Lateral Tras. Izq.', cx: 72, cy: 264 },
  { id: 'puerta_tras_der', nombre: 'Puerta / Lateral Tras. Der.', cx: 248, cy: 264 },
  { id: 'parabrisas_tras', nombre: 'Luneta / Vidrio Trasero', cx: 160, cy: 292 },
  { id: 'maletero', nombre: 'Maletero / Compuerta Trasera', cx: 160, cy: 336 },
  { id: 'parachoques_tras', nombre: 'Parachoques Trasero', cx: 160, cy: 374 },
  { id: 'llantas_rines', nombre: 'Llantas / Rines / Frenos', cx: 256, cy: 322 }
]

const ZONAS_MOTO: ZonaBlueprint[] = [
  { id: 'llanta_del', nombre: 'Llanta y Disco Delantero', cx: 78, cy: 235 },
  { id: 'guardabarro_del', nombre: 'Guardabarros Delantero', cx: 95, cy: 184 },
  { id: 'telescopios', nombre: 'Telescopios / Suspensión Del.', cx: 124, cy: 175 },
  { id: 'faro_careta', nombre: 'Faro Delantero / Careta', cx: 112, cy: 122 },
  { id: 'manillar_espejos', nombre: 'Manillar, Maniguetas y Espejos', cx: 148, cy: 88 },
  { id: 'tablero', nombre: 'Tablero / Instrumentos', cx: 165, cy: 114 },
  { id: 'tanque', nombre: 'Tanque de Combustible', cx: 205, cy: 132 },
  { id: 'motor_carcasa', nombre: 'Motor / Carcasas / Pedal', cx: 212, cy: 212 },
  { id: 'carenado_tapas', nombre: 'Tapas Laterales / Carenado', cx: 258, cy: 176 },
  { id: 'asiento', nombre: 'Asiento / Tapizado', cx: 292, cy: 128 },
  { id: 'escape', nombre: 'Escape / Silenciador', cx: 318, cy: 222 },
  { id: 'kit_arrastre', nombre: 'Cadena / Kit de Arrastre', cx: 300, cy: 248 },
  { id: 'colin_luces', nombre: 'Colín / Faro Trasero / Guiñadores', cx: 368, cy: 134 },
  { id: 'llanta_tras', nombre: 'Llanta y Freno Trasero', cx: 356, cy: 235 }
]

const TIPOS_DEFECTO = [
  'Rayón / Raspón',
  'Golpe / Abolladura',
  'Roto / Fisurado',
  'Pieza Faltante',
  'Desgaste / Falla Previa'
]

interface VehicleDamageInspectorProps {
  tipoVehiculo: 'auto' | 'moto'
  onChangeTipoVehiculo?: (tipo: 'auto' | 'moto') => void
  allowSwitchTipo?: boolean
  sinDefectos: boolean
  onChangeSinDefectos?: (val: boolean) => void
  defectos: DefectoVehiculo[]
  onChangeDefectos?: (items: DefectoVehiculo[]) => void
  locked?: boolean
  readOnly?: boolean
}

export default function VehicleDamageInspector({
  tipoVehiculo,
  onChangeTipoVehiculo,
  allowSwitchTipo = true,
  sinDefectos,
  onChangeSinDefectos,
  defectos,
  onChangeDefectos,
  locked = false,
  readOnly = false
}: VehicleDamageInspectorProps) {
  const [activeZona, setActiveZona] = useState<ZonaBlueprint | null>(null)
  const [draftTipo, setDraftTipo] = useState(TIPOS_DEFECTO[0])
  const [draftNota, setDraftNota] = useState('')

  const zonas = tipoVehiculo === 'auto' ? ZONAS_AUTO : ZONAS_MOTO

  const handleSelectZona = (z: ZonaBlueprint) => {
    if (readOnly || locked) return
    const existing = defectos.find(d => d.zona_id === z.id)
    setActiveZona(z)
    setDraftTipo(existing?.tipo_defecto || TIPOS_DEFECTO[0])
    setDraftNota(existing?.nota || '')
    if (sinDefectos && onChangeSinDefectos) {
      onChangeSinDefectos(false)
    }
  }

  const handleConfirmZona = () => {
    if (!activeZona || !onChangeDefectos) return
    const item: DefectoVehiculo = {
      zona_id: activeZona.id,
      zona_nombre: activeZona.nombre,
      tipo_defecto: draftTipo,
      nota: draftNota.trim()
    }
    const exists = defectos.some(d => d.zona_id === activeZona.id)
    const updated = exists
      ? defectos.map(d => (d.zona_id === activeZona.id ? item : d))
      : [...defectos, item]

    onChangeDefectos(updated)
    if (onChangeSinDefectos) onChangeSinDefectos(false)
    setActiveZona(null)
    setDraftNota('')
  }

  const handleRemoveZona = (zonaId: string) => {
    if (readOnly || !onChangeDefectos) return
    onChangeDefectos(defectos.filter(d => d.zona_id !== zonaId))
    if (activeZona?.id === zonaId) setActiveZona(null)
  }

  const handleToggleSinDefectos = (checked: boolean) => {
    if (readOnly || locked || !onChangeSinDefectos) return
    onChangeSinDefectos(checked)
    if (checked && onChangeDefectos) {
      onChangeDefectos([])
      setActiveZona(null)
    }
  }

  return (
    <div className={`rounded-2xl border border-outline-variant/20 bg-surface-container-low p-3.5 sm:p-5 space-y-4 sm:space-y-5 relative ${locked ? 'opacity-60' : ''}`}>
      {locked && !readOnly && (
        <div className="absolute inset-0 z-20 bg-slate-900/20 backdrop-blur-[1px] rounded-2xl flex items-center justify-center p-4 text-center">
          <span className="bg-white text-slate-800 px-4 py-2 rounded-xl text-xs font-black shadow flex items-center gap-2">
            <span className="material-symbols-outlined text-sm">lock</span>
            Completa primero el WhatsApp del cliente para habilitar la inspección visual
          </span>
        </div>
      )}

      {/* Cabecera: Selector Auto / Moto y Check de Sin Defectos */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/15">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {allowSwitchTipo && !readOnly ? (
            <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex rounded-xl bg-surface-container-highest p-1">
              <button
                type="button"
                onClick={() => {
                  onChangeTipoVehiculo?.('auto')
                  onChangeDefectos?.([])
                  setActiveZona(null)
                }}
                className={`justify-center px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                  tipoVehiculo === 'auto'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base">directions_car</span>
                Auto / Camioneta
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeTipoVehiculo?.('moto')
                  onChangeDefectos?.([])
                  setActiveZona(null)
                }}
                className={`justify-center px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                  tipoVehiculo === 'moto'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base">two_wheeler</span>
                Motocicleta
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-black uppercase tracking-wider">
              <span className="material-symbols-outlined text-base">
                {tipoVehiculo === 'moto' ? 'two_wheeler' : 'directions_car'}
              </span>
               Esquema: {tipoVehiculo === 'moto' ? 'Motocicleta' : 'Automóvil'}
            </span>
          )}
        </div>

        {!readOnly && (
          <label className="inline-flex items-center gap-2 cursor-pointer bg-white px-3.5 py-2 rounded-xl border border-outline-variant/30 shadow-sm">
            <input
              type="checkbox"
              checked={sinDefectos}
              onChange={e => handleToggleSinDefectos(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span className="text-xs font-black text-emerald-800">
              Ingresó sin daños ni defectos visibles
            </span>
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Lienzo SVG Interactivo */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-outline-variant/20 p-4 flex flex-col items-center justify-center shadow-inner">
          {!readOnly && (
            <p className="text-[11px] font-bold text-on-surface-variant mb-2 text-center">
              Toca cualquier punto sobre la silueta para marcar golpes, rayones o piezas defectuosas:
            </p>
          )}

          {tipoVehiculo === 'auto' ? (
            <svg viewBox="0 0 320 400" className="w-full max-w-[260px] h-auto select-none">
              {/* Ruedas */}
              <rect x="44" y="72" width="20" height="52" rx="6" fill="#1e293b" />
              <rect x="256" y="72" width="20" height="52" rx="6" fill="#1e293b" />
              <rect x="44" y="280" width="20" height="52" rx="6" fill="#1e293b" />
              <rect x="256" y="280" width="20" height="52" rx="6" fill="#1e293b" />

              {/* Carrocería Principal */}
              <path
                d="M95,24 Q160,12 225,24 Q256,36 258,85 L258,325 Q256,372 222,382 Q160,390 98,382 Q64,372 62,325 L62,85 Q64,36 95,24 Z"
                fill="#f1f5f9"
                stroke="#334155"
                strokeWidth="3"
              />
              {/* Capó */}
              <path d="M82,52 Q160,42 238,52 L230,122 L90,122 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.5" />
              {/* Parabrisas delantero */}
              <path d="M90,124 L230,124 L218,164 L102,164 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.5" />
              {/* Techo */}
              <rect x="102" y="166" width="116" height="104" rx="8" fill="#f8fafc" stroke="#64748b" strokeWidth="1.5" />
              {/* Luneta trasera */}
              <path d="M102,272 L218,272 L228,308 L92,308 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.5" />
              {/* Maletero */}
              <path d="M92,310 L228,310 L234,362 Q160,370 86,362 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.5" />
              {/* Faros delanteros y traseros */}
              <ellipse cx="90" cy="36" rx="14" ry="7" fill="#fef08a" stroke="#ca8a04" strokeWidth="1.5" />
              <ellipse cx="230" cy="36" rx="14" ry="7" fill="#fef08a" stroke="#ca8a04" strokeWidth="1.5" />
              <rect x="78" y="368" width="28" height="9" rx="4" fill="#fca5a5" stroke="#dc2626" strokeWidth="1.2" />
              <rect x="214" y="368" width="28" height="9" rx="4" fill="#fca5a5" stroke="#dc2626" strokeWidth="1.2" />
              {/* Espejos */}
              <ellipse cx="52" cy="156" rx="10" ry="6" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
              <ellipse cx="268" cy="156" rx="10" ry="6" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />

              {/* Puntos Interactivos */}
              {zonas.map((z) => {
                const idx = defectos.findIndex(d => d.zona_id === z.id)
                const marked = idx !== -1
                const isSelected = activeZona?.id === z.id
                return (
                  <g
                    key={z.id}
                    onClick={() => handleSelectZona(z)}
                    className={readOnly ? '' : 'cursor-pointer group'}
                  >
                    <title>{z.nombre}</title>
                    <circle
                      cx={z.cx}
                      cy={z.cy}
                      r={marked ? 13 : isSelected ? 12 : 9}
                      fill={marked ? '#dc2626' : isSelected ? '#ea580c' : '#0f172a'}
                      fillOpacity={marked ? 0.95 : isSelected ? 0.9 : readOnly ? 0.12 : 0.25}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {marked && (
                      <text
                        x={z.cx}
                        y={z.cy + 4}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="900"
                      >
                        {idx + 1}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          ) : (
            <svg viewBox="0 0 440 310" className="w-full max-w-[360px] h-auto select-none">
              {/* Llanta Delantera */}
              <circle cx="80" cy="232" r="48" fill="none" stroke="#1e293b" strokeWidth="14" />
              <circle cx="80" cy="232" r="22" fill="none" stroke="#64748b" strokeWidth="3" />
              {/* Llanta Trasera */}
              <circle cx="356" cy="232" r="50" fill="none" stroke="#1e293b" strokeWidth="16" />
              <circle cx="356" cy="232" r="22" fill="none" stroke="#64748b" strokeWidth="3" />

              {/* Telescopios y Manillar */}
              <line x1="80" y1="232" x2="146" y2="92" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
              <line x1="132" y1="88" x2="168" y2="92" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
              {/* Guardabarro Delantero */}
              <path d="M48,188 Q82,164 116,186" fill="none" stroke="#334155" strokeWidth="7" strokeLinecap="round" />
              {/* Faro Delantero */}
              <polygon points="104,116 132,106 134,136 108,136" fill="#fef08a" stroke="#ca8a04" strokeWidth="2" />

              {/* Chasis, Tanque, Asiento y Colín */}
              <path
                d="M150,136 Q198,96 248,136 L246,162 L158,162 Z"
                fill="#cbd5e1"
                stroke="#1e293b"
                strokeWidth="3"
              />
              <path
                d="M246,140 L334,122 L386,126 L362,150 L246,162 Z"
                fill="#1e293b"
                stroke="#0f172a"
                strokeWidth="2"
              />
              {/* Bloque de Motor */}
              <rect x="176" y="166" width="76" height="66" rx="10" fill="#94a3b8" stroke="#334155" strokeWidth="3" />
              {/* Basculante y Cadena */}
              <line x1="252" y1="222" x2="356" y2="232" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
              {/* Escape */}
              <path d="M228,226 L295,232 L382,204 L388,218 L296,246 L224,236 Z" fill="#e2e8f0" stroke="#475569" strokeWidth="2.5" />

              {/* Puntos Interactivos Moto */}
              {zonas.map((z) => {
                const idx = defectos.findIndex(d => d.zona_id === z.id)
                const marked = idx !== -1
                const isSelected = activeZona?.id === z.id
                return (
                  <g
                    key={z.id}
                    onClick={() => handleSelectZona(z)}
                    className={readOnly ? '' : 'cursor-pointer'}
                  >
                    <title>{z.nombre}</title>
                    <circle
                      cx={z.cx}
                      cy={z.cy}
                      r={marked ? 13 : isSelected ? 12 : 9}
                      fill={marked ? '#dc2626' : isSelected ? '#ea580c' : '#0f172a'}
                      fillOpacity={marked ? 0.95 : isSelected ? 0.9 : readOnly ? 0.12 : 0.28}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {marked && (
                      <text
                        x={z.cx}
                        y={z.cy + 4}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="900"
                      >
                        {idx + 1}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          )}
        </div>

        {/* Panel Derecho: Editor de Zona Seleccionada y Resumen de Defectos */}
        <div className="lg:col-span-6 space-y-4">
          {!readOnly && activeZona && (
            <div className="bg-white p-4 rounded-xl border-2 border-orange-500/60 shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-wider text-orange-700 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">report_problem</span>
                  Zona: {activeZona.nombre}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveZona(null)}
                  className="text-xs font-bold text-outline hover:text-on-surface"
                >
                  Cerrar
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  Tipo de Daño / Defecto
                </label>
                <select
                  value={draftTipo}
                  onChange={e => setDraftTipo(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-bold outline-none"
                >
                  {TIPOS_DEFECTO.map(td => (
                    <option key={td} value={td}>{td}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  Observación específica (Opcional)
                </label>
                <input
                  type="text"
                  value={draftNota}
                  onChange={e => setDraftNota(sanitizeGeneralText(e.target.value, 100))}
                  placeholder="Ej: Raspón previo en esquina derecha..."
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                {defectos.some(d => d.zona_id === activeZona.id) && (
                  <button
                    type="button"
                    onClick={() => handleRemoveZona(activeZona.id)}
                    className="px-3 py-1.5 rounded-lg bg-error/10 text-error text-xs font-black"
                  >
                    Quitar Marca
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleConfirmZona}
                  className="px-4 py-1.5 rounded-lg bg-red-600 text-white text-xs font-black shadow-sm"
                >
                  Marcar Defecto
                </button>
              </div>
            </div>
          )}

          {/* Lista de Defectos Registrados */}
          <div className="space-y-2">
            <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
              Estado Físico Registrado en Recepción ({defectos.length})
            </h4>

            {sinDefectos && defectos.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-lg">verified</span>
                El vehículo ingresó sin daños ni defectos preexistentes reportados.
              </div>
            ) : defectos.length === 0 ? (
              <div className="p-4 rounded-xl bg-white border border-dashed border-outline-variant/40 text-xs text-on-surface-variant font-medium">
                {readOnly
                  ? 'No se reportaron defectos visuales al momento de la recepción.'
                  : 'Ningún defecto marcado aún. Toca una parte del vehículo si presenta algún detalle o marca la casilla "Ingresó sin daños".'}
              </div>
            ) : (
              <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {defectos.map((d, idx) => (
                  <li
                    key={d.zona_id}
                    className="flex items-start justify-between gap-2 bg-white p-3 rounded-xl border border-red-200 shadow-sm"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-black text-on-surface">{d.zona_nombre}</p>
                        <p className="text-[11px] font-bold text-red-700">{d.tipo_defecto}</p>
                        {d.nota && (
                          <p className="text-[11px] text-on-surface-variant mt-0.5 italic">&quot;{d.nota}&quot;</p>
                        )}
                      </div>
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleRemoveZona(d.zona_id)}
                        title="Eliminar marca"
                        className="text-outline hover:text-error"
                      >
                        <span className="material-symbols-outlined text-base">close</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

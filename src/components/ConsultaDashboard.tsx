'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import Link from 'next/link'
import VehicleDamageInspector from '@/components/VehicleDamageInspector'

function sanitizeText(str: string) {
  if (!str) return ''
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  )
}

const ESTADOS = ['revision', 'reparacion', 'listo', 'entregado']

export default function ConsultaDashboard({ orderData }: { orderData: any }) {
  const { orden, taller_nombre, repuestos = [], servicios = [], evidencias = [] } = orderData
  const currentStateIndex = ESTADOS.indexOf(orden.estado)

  const repuestosTotal = repuestos.reduce(
    (acc: number, cur: any) => acc + Number(cur.precio) * Number(cur.cantidad || 1),
    0
  )
  const manoObraTotal = Number(orden.mano_obra_costo || 0)
  const grantTotal = repuestosTotal + manoObraTotal
  const sanitizedCliente = sanitizeText(orden.cliente_nombre)

  const defectosIngreso = Array.isArray(orden.inspeccion_ingreso) ? orden.inspeccion_ingreso : []
  const tipoVehiculo: 'auto' | 'moto' = orden.tipo_vehiculo === 'moto' ? 'moto' : 'auto'

  return (
    <div className="bg-surface font-body text-on-surface antialiased min-h-screen">
      {/* TopAppBar */}
      <header className="fixed top-0 right-0 left-0 z-30 glass-header flex items-center justify-between px-8 py-4 shadow-xl shadow-slate-900/5">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-primary-container rounded flex items-center justify-center text-on-primary-container">
            <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
          </div>
          <div>
            <p className="text-sm font-bold text-on-surface leading-none">WorkshopPro</p>
            <p className="text-[10px] text-on-surface-variant uppercase font-medium">Customer Portal</p>
          </div>
        </div>
        <Link href="/">
          <button className="text-sm font-bold text-on-surface-variant hover:text-primary transition-colors">Volver</button>
        </Link>
      </header>
      
      <main className="p-8 pt-28 space-y-12 max-w-7xl mx-auto">
        <div className="flex items-end justify-between">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
            <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1">Dossier: {orden.placa}</h1>
            <p className="text-on-surface-variant font-medium">Propietario: {sanitizedCliente} | Administrado por: {taller_nombre}</p>
          </motion.div>
        </div>

        {/* Timeline Stepper */}
        <motion.div 
          className="bg-surface-container-lowest p-8 rounded-xl border border-outline-variant/10 industrial-shadow"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        >
          <h3 className="text-xl font-bold text-on-surface tracking-tight mb-8">Estado Operativo</h3>
          <div className="relative flex justify-between items-center mb-4">
            <div className="absolute left-0 right-0 h-1 bg-surface-container-high z-0 top-6"></div>
            {ESTADOS.map((estado, idx) => {
              const isCompleted = idx < currentStateIndex
              const isActive = idx === currentStateIndex
              
              let markerClass = "bg-surface-container text-on-surface-variant border-surface-container-high"
              let colorLine = "text-on-surface-variant"
              
              if (isActive) {
                markerClass = "bg-primary-container text-on-primary-container border-primary shadow-lg ring-4 ring-primary-container/20 scale-110"
                colorLine = "text-on-primary-container font-black"
              } else if (isCompleted) {
                markerClass = "bg-green-100 text-green-700 border-green-500"
              }

              return (
                <div key={estado} className="relative z-10 flex flex-col items-center gap-2">
                  <div className={`w-12 h-12 rounded-full border flex justify-center items-center font-bold transition-all ${markerClass}`}>
                    {isCompleted ? <span className="material-symbols-outlined text-sm font-bold">check</span> : idx + 1}
                  </div>
                  <span className={`text-[11px] uppercase tracking-widest ${colorLine}`}>{estado}</span>
                </div>
              )
            })}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Financial Breakdown */}
          <motion.div 
            className="lg:col-span-2 bg-surface-container-lowest p-8 rounded-xl border border-outline-variant/10 industrial-shadow flex flex-col justify-between"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          >
            <div>
              <h3 className="text-xl font-bold text-on-surface tracking-tight mb-1">Cotización Técnica Transparente</h3>
              <p className="text-xs text-on-surface-variant font-medium">Detalle desglosado de Servicios de Mano de Obra y Repuestos</p>
            </div>
            
            <div className="mt-8">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-high">
                  <tr>
                    <th className="px-6 py-4 text-[10px] font-black uppercase text-on-surface-variant rounded-tl-lg">Concepto / Servicio / Pieza</th>
                    <th className="px-6 py-4 text-[10px] font-black uppercase text-on-surface-variant w-36 text-right rounded-tr-lg">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {servicios.length > 0 ? (
                    servicios.map((s: any) => (
                      <tr key={s.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4 text-sm font-medium text-on-surface">
                          <span className="text-[10px] font-black uppercase tracking-wider text-primary block">
                            Mano de Obra • {s.categoria}
                          </span>
                          {s.nombre_servicio}
                          {s.cobra_por_punto && (
                            <span className="block text-xs text-blue-700 font-semibold mt-0.5">
                              {s.cantidad_puntos} punto(s) revisado(s) × ${Number(s.precio_unitario).toFixed(2)}
                              {Array.isArray(s.puntos_marcados) && s.puntos_marcados.length > 0
                                ? ` (${s.puntos_marcados.join(', ')})`
                                : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm font-bold text-on-surface text-right font-mono">
                          ${Number(s.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="hover:bg-surface-container-low transition-colors">
                      <td className="px-6 py-4 text-sm font-medium text-on-surface">Mano de Obra</td>
                      <td className="px-6 py-4 text-sm font-bold text-on-surface text-right font-mono">${manoObraTotal.toFixed(2)}</td>
                    </tr>
                  )}

                  {repuestos.map((r: any) => (
                    <tr key={r.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-6 py-4 text-sm text-on-surface">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                          Repuesto / Insumo
                        </span>
                        {sanitizeText(r.descripcion)}{' '}
                        <span className="text-xs font-bold text-on-surface-variant">x{r.cantidad || 1}</span>
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-on-surface text-right font-mono">
                        ${(Number(r.precio) * Number(r.cantidad || 1)).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-6 flex justify-between items-center bg-primary p-6 rounded-lg text-on-primary">
                <span className="text-sm font-bold uppercase tracking-widest opacity-80">Costo Total</span>
                <span className="text-3xl font-black font-mono">${grantTotal.toFixed(2)}</span>
              </div>
            </div>
          </motion.div>

          {/* Quick Metrics */}
          <motion.div 
            className="flex flex-col gap-6"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          >
            <div className="bg-surface-container-lowest p-6 rounded-xl border-l-4 border-on-primary-container flex flex-col justify-between industrial-shadow">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Evidencias</span>
                <div className="w-8 h-8 bg-primary-container rounded flex items-center justify-center">
                  <span className="material-symbols-outlined text-on-primary-container text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>photo_camera</span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-3xl font-bold tracking-tight text-on-surface">{evidencias.length}</p>
                <div className="flex items-center mt-2 text-[10px] font-bold text-on-surface-variant">
                  Adjuntos fotográficos
                </div>
              </div>
            </div>
            
            <div className="bg-surface-container-lowest p-6 rounded-xl border-l-4 border-outline flex flex-col justify-between industrial-shadow">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Detalles al Ingreso</span>
                <div className="w-8 h-8 bg-surface-container-high rounded flex items-center justify-center">
                  <span className="material-symbols-outlined text-on-surface-variant text-lg">fact_check</span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xl font-bold tracking-tight text-on-surface">
                  {orden.sin_defectos_ingreso
                    ? 'Sin daños previos'
                    : `${defectosIngreso.length} observación(es)`}
                </p>
                <div className="flex items-center mt-2 text-[10px] font-bold text-on-surface-variant">
                  Acta de recepción certificada
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Acta Visual de Inspección de Recepción */}
        <motion.div
          className="bg-surface-container-lowest p-8 rounded-xl border border-outline-variant/10 industrial-shadow space-y-4"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
        >
          <div>
            <h3 className="text-2xl font-black tracking-tight text-on-surface">Acta Visual de Recepción</h3>
            <p className="text-xs text-on-surface-variant font-medium">
              Registro transparente del estado estético y funcional con el que ingresó el vehículo al taller.
            </p>
          </div>
          <VehicleDamageInspector
            tipoVehiculo={tipoVehiculo}
            sinDefectos={Boolean(orden.sin_defectos_ingreso)}
            defectos={defectosIngreso}
            readOnly
          />
        </motion.div>

        {/* Image Grid */}
        {evidencias.length > 0 && (
          <motion.div 
            className="space-y-6"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
          >
            <h3 className="text-2xl font-black tracking-tight text-on-surface">Fotografías de Inspección</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {evidencias.map((e: any) => (
                <div key={e.id} className="relative aspect-square rounded-xl overflow-hidden border border-outline-variant/20 industrial-shadow group">
                  <Image src={e.url_foto} alt={e.tipo} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-4">
                    <span className="text-white text-[10px] font-black uppercase tracking-widest">{e.tipo}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  )
}

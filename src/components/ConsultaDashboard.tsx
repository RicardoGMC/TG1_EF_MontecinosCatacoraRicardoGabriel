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
const ETIQUETAS_ESTADO: Record<string, string> = {
  revision: 'En Revisión',
  reparacion: 'En Reparación',
  listo: 'Listo',
  entregado: 'Finalizado y Entregado'
}

export default function ConsultaDashboard({ orderData }: { orderData: any }) {
  const {
    orden,
    taller_nombre,
    taller_telefono,
    taller_qr_url,
    repuestos = [],
    servicios = [],
    evidencias = [],
    historial_placa = []
  } = orderData
  const currentStateIndex = ESTADOS.indexOf(orden.estado)
  const fechaOrden = orden.created_at
    ? new Date(orden.created_at).toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : ''
  const otrosTrabajos = Array.isArray(historial_placa)
    ? historial_placa.filter((h: any) => h.id !== orden.id)
    : []
  const placaUrlSafe = String(orden.placa || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()

  const repuestosTotal = repuestos.reduce(
    (acc: number, cur: any) => acc + Number(cur.precio) * Number(cur.cantidad || 1),
    0
  )
  const manoObraTotal = Number(orden.mano_obra_costo || 0)
  const grantTotal = repuestosTotal + manoObraTotal
  const rawTelDigits = String(taller_telefono || '').replace(/[^0-9]/g, '')
  const intlTelDigits = rawTelDigits.length === 8 ? `591${rawTelDigits}` : rawTelDigits
  const whatsappComprobanteUrl = intlTelDigits
    ? `https://wa.me/${intlTelDigits}?text=${encodeURIComponent(
        `Hola, envío el comprobante de pago por transferencia QR de mi vehículo placa ${orden.placa} por Bs. ${grantTotal.toFixed(2)}.`
      )}`
    : null
  const sanitizedCliente = sanitizeText(orden.cliente_nombre)

  const defectosIngreso = Array.isArray(orden.inspeccion_ingreso) ? orden.inspeccion_ingreso : []
  const tipoVehiculo: 'auto' | 'moto' = orden.tipo_vehiculo === 'moto' ? 'moto' : 'auto'

  return (
    <div className="bg-surface font-body text-on-surface antialiased min-h-screen">
      {/* TopAppBar */}
      <header className="fixed top-0 right-0 left-0 z-30 glass-header flex items-center justify-between px-4 sm:px-8 py-3.5 shadow-xl shadow-slate-900/5">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-primary-container rounded flex items-center justify-center text-on-primary-container">
            <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
          </div>
          <div>
            <p className="text-sm font-bold text-on-surface leading-none">Mecánico Pro</p>
            <p className="text-[10px] text-on-surface-variant uppercase font-medium">Portal del Cliente</p>
          </div>
        </div>
        <Link href="/">
          <button className="text-sm font-bold text-on-surface-variant hover:text-primary transition-colors">Volver</button>
        </Link>
      </header>
      
      <main className="p-4 sm:p-8 pt-24 sm:pt-28 space-y-8 sm:space-y-12 max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="space-y-1">
            <h1 className="text-2xl sm:text-4xl font-black tracking-tighter text-on-surface break-words">
              Expediente: {orden.placa}
            </h1>
            <p className="text-xs sm:text-base text-on-surface-variant font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Propietario: <strong>{sanitizedCliente}</strong></span>
              <span className="opacity-40">|</span>
              <span>Taller: <strong>{taller_nombre}</strong>{taller_telefono ? ` (${taller_telefono})` : ''}</span>
              {fechaOrden && (
                <>
                  <span className="opacity-40">|</span>
                  <span>Fecha: <strong>{fechaOrden}</strong></span>
                </>
              )}
            </p>
          </motion.div>

          <span
            className={`self-start sm:self-auto px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider ${
              orden.estado === 'entregado'
                ? 'bg-emerald-600 text-white'
                : orden.estado === 'cancelado'
                  ? 'bg-red-100 text-red-800 border border-red-300'
                  : 'bg-primary text-on-primary'
            }`}
          >
            {ETIQUETAS_ESTADO[orden.estado] || orden.estado}
          </span>
        </div>

        {/* Timeline Stepper */}
        <motion.div 
          className="bg-surface-container-lowest p-4 sm:p-8 rounded-xl border border-outline-variant/10 industrial-shadow"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        >
          <h3 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight mb-6 sm:mb-8">Estado Operativo</h3>
          <div className="relative flex justify-between items-start sm:items-center mb-2 sm:mb-4 gap-1">
            <div className="absolute left-4 right-4 sm:left-0 sm:right-0 h-1 bg-surface-container-high z-0 top-4 sm:top-6"></div>
            {ESTADOS.map((estado, idx) => {
              const isCompleted = idx < currentStateIndex
              const isActive = idx === currentStateIndex
              
              let markerClass = "bg-surface-container text-on-surface-variant border-surface-container-high"
              let colorLine = "text-on-surface-variant"
              
              if (orden.estado === 'entregado') {
                markerClass = "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                colorLine = "text-emerald-700 font-black"
              } else if (isActive) {
                markerClass = "bg-primary-container text-on-primary-container border-primary shadow-lg ring-4 ring-primary-container/20 scale-105 sm:scale-110"
                colorLine = "text-on-primary-container font-black"
              } else if (isCompleted) {
                markerClass = "bg-green-100 text-green-700 border-green-500"
              }

              return (
                <div key={estado} className="relative z-10 flex flex-col items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
                  <div className={`w-9 h-9 sm:w-12 sm:h-12 rounded-full border flex justify-center items-center text-xs sm:text-base font-bold transition-all ${markerClass}`}>
                    {isCompleted || orden.estado === 'entregado' ? <span className="material-symbols-outlined text-xs sm:text-sm font-bold">check</span> : idx + 1}
                  </div>
                  <span className={`text-[9px] sm:text-[11px] text-center uppercase tracking-wider sm:tracking-widest leading-tight px-0.5 ${colorLine}`}>
                    {estado === 'entregado' ? (
                      <>
                        <span className="sm:hidden">Finalizado</span>
                        <span className="hidden sm:inline">Finalizado y Entregado</span>
                      </>
                    ) : (
                      ETIQUETAS_ESTADO[estado] || estado
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          {/* Financial Breakdown */}
          <motion.div 
            className="lg:col-span-2 bg-surface-container-lowest p-4 sm:p-8 rounded-xl border border-outline-variant/10 industrial-shadow flex flex-col justify-between min-w-0"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          >
            <div>
              <h3 className="text-xl font-bold text-on-surface tracking-tight mb-1">Cotización Técnica Transparente</h3>
              <p className="text-xs text-on-surface-variant font-medium">Detalle desglosado de Servicios de Mano de Obra y Repuestos</p>
            </div>
            
            <div className="mt-6 sm:mt-8 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-high">
                  <tr>
                    <th className="px-3 sm:px-6 py-3 sm:py-4 text-[10px] font-black uppercase text-on-surface-variant rounded-tl-lg">Concepto / Servicio / Pieza</th>
                    <th className="px-3 sm:px-6 py-3 sm:py-4 text-[10px] font-black uppercase text-on-surface-variant w-28 sm:w-36 text-right rounded-tr-lg">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {servicios.length > 0 ? (
                    servicios.map((s: any) => (
                      <tr key={s.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-3 sm:px-6 py-4 text-sm font-medium text-on-surface">
                          <span className="text-[10px] font-black uppercase tracking-wider text-primary block">
                            Mano de Obra • {s.categoria}
                          </span>
                          {s.nombre_servicio}
                          {s.cobra_por_punto && (
                            <span className="block text-xs text-blue-700 font-semibold mt-0.5">
                              {s.cantidad_puntos} punto(s) revisado(s) × Bs. {Number(s.precio_unitario).toFixed(2)}
                              {Array.isArray(s.puntos_marcados) && s.puntos_marcados.length > 0
                                ? ` (${s.puntos_marcados.join(', ')})`
                                : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-3 sm:px-6 py-4 text-sm font-bold text-on-surface text-right font-mono whitespace-nowrap">
                          Bs. {Number(s.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="hover:bg-surface-container-low transition-colors">
                      <td className="px-3 sm:px-6 py-4 text-sm font-medium text-on-surface">Mano de Obra</td>
                      <td className="px-3 sm:px-6 py-4 text-sm font-bold text-on-surface text-right font-mono whitespace-nowrap">Bs. {manoObraTotal.toFixed(2)}</td>
                    </tr>
                  )}

                  {repuestos.map((r: any) => (
                    <tr key={r.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-3 sm:px-6 py-4 text-sm text-on-surface">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                          Repuesto / Insumo
                        </span>
                        {sanitizeText(r.descripcion)}{' '}
                        <span className="text-xs font-bold text-on-surface-variant">x{r.cantidad || 1}</span>
                      </td>
                      <td className="px-3 sm:px-6 py-4 text-sm font-bold text-on-surface text-right font-mono whitespace-nowrap">
                        Bs. {(Number(r.precio) * Number(r.cantidad || 1)).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-6 flex flex-col sm:flex-row justify-between items-center gap-2 bg-primary p-4 sm:p-6 rounded-lg text-on-primary">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-widest opacity-80">Costo Total</span>
                <span className="text-2xl sm:text-3xl font-black font-mono">Bs. {grantTotal.toFixed(2)}</span>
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

            {taller_qr_url && orden.estado === 'listo' && grantTotal > 0 && (
              <div className="bg-surface-container-lowest p-5 sm:p-6 rounded-xl border-l-4 border-indigo-600 flex flex-col items-center text-center gap-3 industrial-shadow">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700">
                  Pago por Transferencia QR Oficial
                </span>
                <img
                  src={taller_qr_url}
                  alt="Código QR del Taller"
                  className="w-44 h-44 object-contain rounded-lg border border-slate-200 p-2 bg-white"
                />
                <p className="text-xs text-on-surface-variant font-bold">
                  Importe a cancelar: <strong className="font-mono text-indigo-900 text-sm">Bs. {grantTotal.toFixed(2)}</strong>
                </p>
                <div className="w-full bg-indigo-50/80 border border-indigo-100 rounded-xl p-3 text-[11px] text-slate-700 leading-relaxed space-y-2">
                  <p>
                    Una vez realizado el pago, <strong>envía el comprobante al WhatsApp</strong> del taller{' '}
                    <strong>{taller_nombre}</strong>
                    {taller_telefono ? (
                      <>
                        :{' '}
                        <strong className="font-mono text-slate-900 block mt-0.5 text-xs">
                          {taller_telefono}
                        </strong>
                      </>
                    ) : (
                      '.'
                    )}
                  </p>
                  {whatsappComprobanteUrl && (
                    <a
                      href={whatsappComprobanteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-[11px] font-black uppercase tracking-wider transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm">chat</span>
                      Enviar Comprobante por WhatsApp
                    </a>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>

        {/* Acta Visual de Inspección de Recepción */}
        <motion.div
          className="bg-surface-container-lowest p-4 sm:p-8 rounded-xl border border-outline-variant/10 industrial-shadow space-y-4"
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
            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-on-surface">Fotografías de Inspección</h3>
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

        {/* Historial de Otros Trabajos Realizados al Mismo Vehículo */}
        {otrosTrabajos.length > 0 && (
          <motion.div
            className="space-y-4 pt-4 border-t border-outline-variant/20"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 }}
          >
            <div>
              <h3 className="text-xl sm:text-2xl font-black tracking-tight text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">history</span>
                Otros Trabajos Registrados de la Placa {orden.placa} ({otrosTrabajos.length})
              </h3>
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                Consulta todas las intervenciones anteriores o activas realizadas a tu vehículo en nuestros talleres.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {otrosTrabajos.map((h: any) => {
                const fechaH = h.created_at
                  ? new Date(h.created_at).toLocaleDateString('es-BO', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : ''
                const serviciosResumen = Array.isArray(h.servicios)
                  ? h.servicios.map((s: any) => s.nombre_servicio)
                  : []
                const repuestosResumen = Array.isArray(h.repuestos)
                  ? h.repuestos.map((r: any) => `${r.cantidad}x ${r.descripcion}`)
                  : []

                return (
                  <div
                    key={h.id}
                    className="bg-surface-container-lowest p-4 sm:p-5 rounded-2xl border border-outline-variant/15 industrial-shadow flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            h.estado === 'entregado'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : h.estado === 'cancelado'
                                ? 'bg-red-100 text-red-800 border border-red-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {ETIQUETAS_ESTADO[h.estado] || (h.estado === 'cancelado' ? 'Cancelado' : h.estado)}
                        </span>
                        <span className="text-xs font-mono font-bold text-on-surface-variant">{fechaH}</span>
                      </div>

                      <p className="text-sm sm:text-base font-black text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-sm text-primary shrink-0">store</span>
                        <span>Taller: {h.taller_nombre}</span>
                      </p>

                      {h.estado !== 'cancelado' && (
                        <div className="text-xs text-on-surface-variant space-y-1 bg-surface-container-low p-3 rounded-xl">
                          <p>
                            <strong className="text-on-surface">Servicios:</strong>{' '}
                            {serviciosResumen.length > 0
                              ? serviciosResumen.join(', ')
                              : Number(h.mano_obra_costo) > 0
                                ? `Mano de obra general (Bs. ${Number(h.mano_obra_costo).toFixed(2)})`
                                : 'Revisión y diagnóstico general'}
                          </p>
                          <p>
                            <strong className="text-on-surface">Repuestos:</strong>{' '}
                            {repuestosResumen.length > 0 ? repuestosResumen.join(', ') : 'Sin repuestos adicionales'}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant/10">
                      <span className="font-mono font-black text-sm sm:text-base text-emerald-700">
                        Bs. {Number(h.total_calculado || 0).toFixed(2)}
                      </span>
                      <Link
                        href={`/consulta/${h.id}/${placaUrlSafe}`}
                        className="px-3.5 py-1.5 rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-xs font-black transition-colors flex items-center gap-1"
                      >
                        Ver detalle
                        <span className="material-symbols-outlined text-sm">arrow_forward</span>
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  )
}

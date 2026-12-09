'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { sanitizePlaca, validatePlaca } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'

interface ServicioHistorial {
  id: string
  categoria: string
  nombre_servicio: string
  precio_unitario: number
  cobra_por_punto: boolean
  cantidad_puntos: number
  puntos_marcados: string[]
  subtotal: number
}

interface RepuestoHistorial {
  id: string
  descripcion: string
  cantidad: number
  precio: number
  subtotal: number
}

interface OrdenHistorialPublico {
  id: string
  placa: string
  tipo_vehiculo: string
  cliente_nombre: string
  estado: string
  es_activa: boolean
  mano_obra_costo: number
  total_calculado: number
  metodo_pago: string
  sin_defectos_ingreso: boolean
  inspeccion_ingreso: any[]
  motivo_cancelacion: string | null
  created_at: string
  taller_nombre: string
  taller_tipo: string | null
  taller_telefono: string | null
  taller_qr_url: string | null
  foto_principal: string | null
  total_fotos: number
  servicios: ServicioHistorial[]
  repuestos: RepuestoHistorial[]
}

const ETAPAS_FLUJO = [
  { key: 'revision', shortLabel: 'Inspección', fullLabel: 'En Revisión' },
  { key: 'reparacion', shortLabel: 'Reparación', fullLabel: 'En Reparación' },
  { key: 'listo', shortLabel: 'Listo', fullLabel: 'Listo para Entrega' },
  { key: 'entregado', shortLabel: 'Finalizado', fullLabel: 'Finalizado y Entregado' }
]

export default function Home() {
  const [placa, setPlaca] = useState('')
  const [placaConsultada, setPlacaConsultada] = useState('')
  const [placaTouched, setPlacaTouched] = useState(false)
  const [historialOrdenes, setHistorialOrdenes] = useState<OrdenHistorialPublico[]>([])
  const [busquedaRealizada, setBusquedaRealizada] = useState(false)
  const [loadingTracker, setLoadingTracker] = useState(false)
  const [errorTracker, setErrorTracker] = useState('')
  const [infoModalOpen, setInfoModalOpen] = useState(false)
  const resultadosRef = useRef<HTMLElement | null>(null)

  const placaCheck = validatePlaca(placa)

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault()
    setPlacaTouched(true)
    if (!placaCheck.valid) return

    const cleanSearch = placa.trim().toUpperCase()
    setLoadingTracker(true)
    setErrorTracker('')
    setHistorialOrdenes([])
    setBusquedaRealizada(false)

    const { data, error } = await supabase.rpc('consultar_historial_vehiculo_por_placa', {
      p_placa: cleanSearch
    })

    if (error) {
      setErrorTracker('Error al consultar la placa. Por favor intenta nuevamente en unos segundos.')
    } else if (Array.isArray(data) && data.length > 0) {
      setHistorialOrdenes(data as OrdenHistorialPublico[])
      setPlacaConsultada(cleanSearch)
      setBusquedaRealizada(true)
      setTimeout(() => {
        resultadosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 150)
    } else {
      setErrorTracker('No se encontraron trabajos actuales ni historial previo registrados para esta placa.')
    }
    setLoadingTracker(false)
  }

  const getTimelineStep = (stepKey: string, currentStatus: string) => {
    const order = ['revision', 'reparacion', 'listo', 'entregado']
    const idxTarget = order.indexOf(stepKey)
    const idxCurrent = order.indexOf(currentStatus)

    if (currentStatus === 'entregado') {
      return {
        icon: 'check',
        bclass: 'bg-emerald-600 text-white border-emerald-600',
        textClass: 'text-emerald-700 font-black'
      }
    }
    if (idxTarget < idxCurrent) {
      return {
        icon: 'check',
        bclass: 'bg-emerald-600 text-white border-emerald-600',
        textClass: 'text-emerald-700 font-bold'
      }
    }
    if (idxTarget === idxCurrent) {
      return {
        icon: 'sync',
        bclass: 'bg-primary text-on-primary border-primary ring-4 ring-primary/15',
        textClass: 'text-primary font-black'
      }
    }
    return {
      icon: 'schedule',
      bclass: 'bg-surface-container-high text-on-surface-variant border-outline-variant/30',
      textClass: 'text-on-surface-variant font-medium'
    }
  }

  const formatFechaTrabajo = (iso: string) => {
    return new Date(iso).toLocaleDateString('es-BO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'revision':
        return {
          label: 'En Revisión / Diagnóstico',
          cls: 'bg-amber-100 text-amber-900 border-amber-300',
          icon: 'search'
        }
      case 'reparacion':
        return {
          label: 'En Reparación Activa',
          cls: 'bg-blue-100 text-blue-900 border-blue-300',
          icon: 'build'
        }
      case 'listo':
        return {
          label: 'Listo para Entrega',
          cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          icon: 'notifications_active'
        }
      case 'entregado':
        return {
          label: 'Finalizado y Entregado',
          cls: 'bg-emerald-600 text-white border-emerald-700',
          icon: 'task_alt'
        }
      case 'cancelado':
        return {
          label: 'Orden Cancelada',
          cls: 'bg-red-100 text-red-800 border-red-300',
          icon: 'cancel'
        }
      default:
        return {
          label: estado,
          cls: 'bg-slate-200 text-slate-800 border-slate-300',
          icon: 'info'
        }
    }
  }

  const ordenesActivas = historialOrdenes.filter(o => o.es_activa)
  const trabajosAnteriores = historialOrdenes.filter(o => !o.es_activa)
  const placaUrlSafe = (placaConsultada || placa).replace(/[^A-Z0-9]/gi, '').toUpperCase()

  const buildWhatsAppComprobanteUrl = (telefono: string | null, placaVehiculo: string, monto: number) => {
    const raw = String(telefono || '').replace(/[^0-9]/g, '')
    if (!raw) return null
    const intl = raw.length === 8 ? `591${raw}` : raw
    const texto = `Hola, envío el comprobante de pago por transferencia QR de mi vehículo placa ${placaVehiculo} por Bs. ${Number(monto || 0).toFixed(2)}.`
    return `https://wa.me/${intl}?text=${encodeURIComponent(texto)}`
  }

  const bounceTransition: any = {
    type: "spring",
    stiffness: 400,
    damping: 17
  }

  return (
    <div className="bg-background text-on-surface min-h-screen font-body antialiased flex flex-col">
      {/* TopNavBar */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-md shadow-xl shadow-slate-900/5">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 w-full">
          <div className="flex items-center gap-4">
            <span className="text-lg sm:text-xl font-black tracking-tighter text-slate-900 flex items-center gap-2">
              <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
              Mecánico Pro
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <motion.div 
               whileHover={{ scale: 1.05 }}
               whileTap={{ scale: 0.95 }}
            >
              <Link href="/login" className="text-slate-700 font-bold px-3 sm:px-4 py-2 hover:bg-slate-100 rounded-md transition-colors flex items-center gap-1.5 text-xs sm:text-sm">
                <span className="material-symbols-outlined text-base">login</span>
                Acceso Personal
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      <main className="pt-16 sm:pt-24 flex-1">
        {/* Hero Section */}
        <section className="relative px-4 sm:px-6 py-12 sm:py-20 lg:py-28 overflow-hidden">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div className="z-10 min-w-0">
              <span className="inline-block px-3 py-1 mb-5 sm:mb-6 rounded-full bg-secondary-container text-on-secondary-container text-[11px] sm:text-xs font-bold uppercase tracking-widest">
                Diagnóstico Transparente
              </span>
              <motion.h1 
                className="text-3xl sm:text-5xl lg:text-7xl font-extrabold tracking-tighter text-on-surface mb-5 sm:mb-8 leading-[1.12]"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                Supervisa el estado de tu <span className="text-on-primary-container">Auto o Moto</span> en tiempo real.
              </motion.h1>
              <motion.p 
                className="text-base sm:text-xl text-on-surface-variant mb-7 sm:mb-10 max-w-xl leading-relaxed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              >
                Transparencia total en el proceso de mantenimiento. Consulta reparaciones, partes cambiadas y evidencias de tu vehículo al instante.
              </motion.p>
              
              <motion.div 
                className="w-full max-w-2xl bg-surface-container-lowest p-3 sm:p-6 rounded-2xl shadow-xl border border-outline-variant/10"
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.4 }}
              >
                <div className="bg-surface-container-low/90 backdrop-blur-md p-4 sm:p-8 rounded-2xl sm:rounded-3xl border border-outline-variant/10 shadow-lg">
                  <form onSubmit={handleTrack} noValidate className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                      <input 
                        type="text" 
                        value={placa}
                        maxLength={8}
                        onChange={e => {
                          setPlaca(sanitizePlaca(e.target.value))
                          setPlacaTouched(true)
                        }}
                        placeholder="Digita tu Placa (Ej: 1234ABC)" 
                        className={getFieldClass(
                          'w-full sm:flex-1 bg-surface-container-highest rounded-xl px-4 sm:px-6 py-3.5 sm:py-4 text-on-surface placeholder:text-on-surface-variant font-mono text-base sm:text-lg uppercase outline-none transition-all',
                          { touched: placaTouched, hasValue: placa.length > 0, valid: placaCheck.valid }
                        )}
                      />
                      <button disabled={loadingTracker || !placaCheck.valid} type="submit" className="w-full sm:w-auto justify-center bg-primary text-on-primary px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl font-black tracking-tight hover:bg-on-primary-fixed-variant transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        {loadingTracker ? <span className="material-symbols-outlined animate-spin">sync</span> : <span className="material-symbols-outlined">search</span>} 
                        {loadingTracker ? 'Buscando...' : 'Consultar'}
                      </button>
                    </div>
                    <FieldFeedback
                      touched={placaTouched}
                      hasValue={placa.length > 0}
                      valid={placaCheck.valid}
                      error={placaCheck.error}
                      validText="Formato de placa válido"
                    />
                  </form>

                  <AnimatePresence>
                    {errorTracker && (
                      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-4 text-error text-sm font-bold flex items-center justify-center gap-2 text-center">
                        <span className="material-symbols-outlined shrink-0">warning</span>
                        <span>{errorTracker}</span>
                      </motion.p>
                    )}

                    {busquedaRealizada && historialOrdenes.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className="mt-5 pt-4 border-t border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-base">verified</span>
                          </span>
                          <div>
                            <p className="text-xs font-black text-on-surface">
                              Expediente localizado: Placa {historialOrdenes[0].placa}
                            </p>
                            <p className="text-[11px] text-on-surface-variant font-medium">
                              {ordenesActivas.length > 0
                                ? `${ordenesActivas.length} atención activa en curso`
                                : 'Sin reparaciones pendientes'}{' '}
                              • {trabajosAnteriores.length} trabajo(s) anterior(es)
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => resultadosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                          className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 transition-colors"
                        >
                          Ver Historial y Estado
                          <span className="material-symbols-outlined text-sm">arrow_downward</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            </div>
            
            <div className="relative hidden lg:block">
              <div className="absolute -top-20 -right-20 w-96 h-96 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
              <motion.div 
                className="bg-surface-container-lowest rounded-2xl shadow-2xl overflow-hidden border border-outline-variant/10"
                initial={{ x: 50, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.3 }}
              >
                <img 
                  alt="Panel de control automotriz y motocicletas" 
                  className="w-full h-auto object-cover" 
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuCxNMqeEuI0pT35tHWHcdhTuxAQBMCYwSFbygGB26To2SAsSa7pldZBB56FWJ_pWy2yBDB6WkSPNISwhYbzHa6Ihkeox3dHYeTaKpI6FbB26DWV0jB-OqccuWtvcVRtbRc2Mo7zzp_oGnzZ3UjLO9jtIKEL4fW8aDb39NP67b64r5VO_Hsp6Tp9t0s4zvMfizuoqXWafdrTOan54QtEeggTNkZWmJinCEaAvooWhjPt-na7vBHn53xljmkd0mGLXx0KvQ90dWpVZpE" 
                />
              </motion.div>
            </div>
          </div>
        </section>

        {/* SECCIÓN DINÁMICA RESPONSIVA: ESTADO ACTUAL E HISTORIAL COMPLETO DE TRABAJOS DEL VEHÍCULO */}
        {busquedaRealizada && historialOrdenes.length > 0 && (
          <section
            ref={resultadosRef}
            id="expediente-vehiculo"
            className="px-4 sm:px-6 pb-16 sm:pb-24 scroll-mt-20"
          >
            <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10">
              {/* Cabecera Resumen del Vehículo Consultado */}
              <div className="bg-slate-900 text-white p-5 sm:p-8 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4 min-w-0">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-2xl sm:text-3xl">
                      {historialOrdenes[0].tipo_vehiculo === 'moto' ? 'two_wheeler' : 'directions_car'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-orange-400">
                      Expediente Clínico Vehicular
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-black font-mono tracking-tight break-words">
                      Placa: {historialOrdenes[0].placa}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      {historialOrdenes.length} registro(s) encontrado(s) en la red de talleres
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {ordenesActivas.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider">
                      <span className="material-symbols-outlined text-base">car_repair</span>
                      En Atención Actual ({getEstadoBadge(ordenesActivas[0].estado).label})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-black uppercase tracking-wider">
                      <span className="material-symbols-outlined text-base">task_alt</span>
                      Estado Actual: Finalizado y Entregado
                    </span>
                  )}
                </div>
              </div>

              {/* BLOQUE 1: ESTADO ACTUAL DEL VEHÍCULO */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">sensors</span>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight text-on-surface">
                    Estado Actual del Vehículo
                  </h3>
                </div>

                {ordenesActivas.length > 0 ? (
                  <div className="space-y-6">
                    {ordenesActivas.map(activa => {
                      const badge = getEstadoBadge(activa.estado)
                      return (
                        <div
                          key={activa.id}
                          className="bg-surface-container-lowest rounded-3xl border-2 border-primary/30 shadow-lg p-4 sm:p-8 space-y-6"
                        >
                          {/* Encabezado de Orden Activa */}
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-outline-variant/15">
                            <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                              {activa.foto_principal ? (
                                <img
                                  src={activa.foto_principal}
                                  alt={`Ingreso ${activa.placa}`}
                                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-outline-variant/20 shrink-0"
                                />
                              ) : (
                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-surface-container flex items-center justify-center shrink-0">
                                  <span className="material-symbols-outlined text-outline text-2xl">directions_car</span>
                                </div>
                              )}

                              <div className="min-w-0 space-y-1">
                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${badge.cls}`}>
                                  <span className="material-symbols-outlined text-xs">{badge.icon}</span>
                                  {badge.label}
                                </span>
                                <p className="text-base sm:text-lg font-black text-on-surface flex items-center gap-1.5 flex-wrap">
                                  <span className="material-symbols-outlined text-base text-primary shrink-0">store</span>
                                  <span>Taller: {activa.taller_nombre}</span>
                                </p>
                                <p className="text-xs text-on-surface-variant font-medium flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span className="inline-flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[14px]">calendar_today</span>
                                    Ingreso: {formatFechaTrabajo(activa.created_at)}
                                  </span>
                                  {activa.taller_telefono && (
                                    <span className="inline-flex items-center gap-1 font-mono">
                                      <span className="material-symbols-outlined text-[14px]">call</span>
                                      {activa.taller_telefono}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between bg-primary/5 sm:bg-transparent p-3.5 sm:p-0 rounded-2xl">
                              <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                                Presupuesto Actual
                              </span>
                              <span className="text-2xl sm:text-3xl font-mono font-black text-primary">
                                Bs. {Number(activa.total_calculado || 0).toFixed(2)}
                              </span>
                            </div>
                          </div>

                          {/* Barra de Etapas del Vehículo (Responsiva) */}
                          <div className="bg-surface-container-low p-4 sm:p-6 rounded-2xl border border-outline-variant/10">
                            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-4">
                              Progreso de Etapas del Vehículo
                            </p>
                            <div className="relative flex justify-between items-start gap-1">
                              <div className="absolute top-4 sm:top-5 left-5 right-5 sm:left-10 sm:right-10 h-1 bg-surface-container-highest rounded-full z-0" />
                              {ETAPAS_FLUJO.map(step => {
                                const conf = getTimelineStep(step.key, activa.estado)
                                return (
                                  <div key={step.key} className="relative z-10 flex flex-col items-center flex-1 min-w-0">
                                    <div
                                      className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center mb-1.5 shadow-sm ${conf.bclass}`}
                                    >
                                      <span
                                        className={`material-symbols-outlined text-xs sm:text-sm ${
                                          conf.icon === 'sync' ? 'animate-spin' : ''
                                        }`}
                                      >
                                        {conf.icon}
                                      </span>
                                    </div>
                                    <span className={`text-[9px] sm:text-[11px] text-center uppercase tracking-wider leading-tight px-0.5 ${conf.textClass}`}>
                                      <span className="sm:hidden">{step.shortLabel}</span>
                                      <span className="hidden sm:inline">{step.fullLabel}</span>
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          </div>

                          {/* Detalle Técnico de Trabajos y Repuestos de la Orden Activa */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                            <div className="bg-surface-container-low p-4 sm:p-5 rounded-2xl border border-outline-variant/10 space-y-2.5">
                              <h4 className="text-xs font-black uppercase tracking-widest text-on-surface flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-sm text-primary">handyman</span>
                                Servicios y Mano de Obra en Curso
                              </h4>
                              {activa.servicios.length > 0 ? (
                                <ul className="divide-y divide-outline-variant/10">
                                  {activa.servicios.map(s => (
                                    <li key={s.id} className="py-2 flex justify-between items-start gap-2 text-xs">
                                      <div className="min-w-0">
                                        <span className="text-[10px] font-black uppercase text-primary block">
                                          {s.categoria}
                                        </span>
                                        <span className="font-bold text-on-surface">{s.nombre_servicio}</span>
                                        {s.cobra_por_punto && (
                                          <span className="block text-[11px] text-blue-700 font-semibold">
                                            {s.cantidad_puntos} pto(s)
                                            {s.puntos_marcados.length > 0 ? `: ${s.puntos_marcados.join(', ')}` : ''}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-mono font-black text-on-surface shrink-0">
                                        Bs. {Number(s.subtotal).toFixed(2)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              ) : Number(activa.mano_obra_costo) > 0 ? (
                                <div className="flex justify-between items-center text-xs py-2">
                                  <span className="font-bold text-on-surface">Servicio Técnico / Mano de Obra</span>
                                  <span className="font-mono font-black text-on-surface">
                                    Bs. {Number(activa.mano_obra_costo).toFixed(2)}
                                  </span>
                                </div>
                              ) : (
                                <p className="text-xs text-on-surface-variant italic">
                                  Vehículo en etapa de diagnóstico técnico inicial.
                                </p>
                              )}
                            </div>

                            <div className="bg-surface-container-low p-4 sm:p-5 rounded-2xl border border-outline-variant/10 space-y-2.5">
                              <h4 className="text-xs font-black uppercase tracking-widest text-on-surface flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-sm text-blue-600">build_circle</span>
                                Repuestos e Insumos Asignados
                              </h4>
                              {activa.repuestos.length > 0 ? (
                                <ul className="divide-y divide-outline-variant/10">
                                  {activa.repuestos.map(r => (
                                    <li key={r.id} className="py-2 flex justify-between items-start gap-2 text-xs">
                                      <span className="font-bold text-on-surface min-w-0">
                                        <strong className="font-mono text-primary">{r.cantidad}x</strong> {r.descripcion}
                                      </span>
                                      <span className="font-mono font-black text-on-surface shrink-0">
                                        Bs. {Number(r.subtotal).toFixed(2)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-on-surface-variant italic">
                                  Sin repuestos adicionales cargados hasta el momento.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Bloque de Pago por QR + WhatsApp del Taller (ÚNICAMENTE cuando el vehículo está en estado LISTO) */}
                          {activa.estado === 'listo' && activa.taller_qr_url && Number(activa.total_calculado) > 0 && (
                            <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
                              <div className="bg-white p-2.5 rounded-2xl border border-indigo-200 shadow-sm shrink-0">
                                <img
                                  src={activa.taller_qr_url}
                                  alt={`QR de pago ${activa.taller_nombre}`}
                                  className="w-40 h-40 sm:w-44 sm:h-44 object-contain"
                                />
                              </div>

                              <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest">
                                  <span className="material-symbols-outlined text-xs">qr_code_2</span>
                                  Vehículo Listo — Pago por Transferencia QR
                                </span>

                                <p className="text-sm sm:text-base font-black text-slate-900">
                                  Monto total a cancelar:{' '}
                                  <span className="font-mono text-indigo-800 text-lg sm:text-xl">
                                    Bs. {Number(activa.total_calculado).toFixed(2)}
                                  </span>
                                </p>

                                <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                                  Una vez realizada la transferencia, por favor{' '}
                                  <strong>envía tu comprobante de pago por WhatsApp</strong> al número del taller{' '}
                                  <strong>{activa.taller_nombre}</strong>:{' '}
                                  {activa.taller_telefono ? (
                                    <strong className="font-mono text-slate-900 bg-white px-2 py-0.5 rounded border border-indigo-200">
                                      {activa.taller_telefono}
                                    </strong>
                                  ) : (
                                    <span>en recepción de la sucursal</span>
                                  )}
                                  .
                                </p>

                                {buildWhatsAppComprobanteUrl(
                                  activa.taller_telefono,
                                  activa.placa,
                                  Number(activa.total_calculado)
                                ) && (
                                  <div className="pt-1">
                                    <a
                                      href={
                                        buildWhatsAppComprobanteUrl(
                                          activa.taller_telefono,
                                          activa.placa,
                                          Number(activa.total_calculado)
                                        )!
                                      }
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-black uppercase tracking-wider shadow-sm transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-base">chat</span>
                                      Enviar Comprobante al WhatsApp ({activa.taller_telefono})
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Pie de tarjeta activa: Acta Visual / Fotos */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-outline-variant/10">
                            <p className="text-xs text-on-surface-variant font-medium">
                              Recepción:{' '}
                              <strong className="text-on-surface">
                                {activa.sin_defectos_ingreso
                                  ? 'Ingresó sin daños previos'
                                  : `${activa.inspeccion_ingreso?.length || 0} observación(es) estética(s)`}
                              </strong>{' '}
                              • {activa.total_fotos} fotografía(s)
                            </p>

                            <Link
                              href={`/consulta/${activa.id}/${placaUrlSafe}`}
                              className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm hover:opacity-95"
                            >
                              <span className="material-symbols-outlined text-base">open_in_new</span>
                              {activa.estado === 'listo' ? 'Ver Acta Visual, QR y Fotos' : 'Ver Acta Visual y Fotos'}
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="bg-surface-container-lowest rounded-3xl border border-emerald-200 shadow-sm p-5 sm:p-7 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-2xl">verified</span>
                        </div>
                        <div>
                          <h4 className="text-base sm:text-lg font-black text-on-surface">
                            Vehículo Finalizado y Entregado (Sin reparaciones pendientes)
                          </h4>
                          <p className="text-xs sm:text-sm text-on-surface-variant">
                            Última atención registrada el{' '}
                            <strong>{formatFechaTrabajo(historialOrdenes[0].created_at)}</strong> en{' '}
                            <strong>{historialOrdenes[0].taller_nombre}</strong>.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Etapas completadas de la última atención */}
                    {historialOrdenes[0].estado === 'entregado' && (
                      <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-100">
                        <div className="relative flex justify-between items-start gap-1">
                          <div className="absolute top-4 left-5 right-5 sm:left-10 sm:right-10 h-1 bg-emerald-300 rounded-full z-0" />
                          {ETAPAS_FLUJO.map(step => (
                            <div key={step.key} className="relative z-10 flex flex-col items-center flex-1 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white border-2 border-emerald-600 flex items-center justify-center mb-1.5 shadow-sm">
                                <span className="material-symbols-outlined text-xs">check</span>
                              </div>
                              <span className="text-[9px] sm:text-[11px] text-center uppercase tracking-wider font-black text-emerald-800 leading-tight px-0.5">
                                <span className="sm:hidden">{step.shortLabel}</span>
                                <span className="hidden sm:inline">{step.fullLabel}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* BLOQUE 2: HISTORIAL DE TODOS LOS TRABAJOS ANTERIORES REALIZADOS AL VEHÍCULO */}
              {trabajosAnteriores.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-slate-700">history</span>
                      <h3 className="text-xl sm:text-2xl font-black tracking-tight text-on-surface">
                        Trabajos Realizados Anteriormente ({trabajosAnteriores.length})
                      </h3>
                    </div>
                    <p className="text-xs text-on-surface-variant font-medium">
                      Detalle histórico de talleres donde fue atendido, fechas, etapas y reparaciones efectuadas.
                    </p>
                  </div>

                  <div className="space-y-5">
                    {trabajosAnteriores.map((item, index) => {
                      const badge = getEstadoBadge(item.estado)
                      const esCancelado = item.estado === 'cancelado'

                      return (
                        <div
                          key={item.id}
                          className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 shadow-sm p-4 sm:p-7 space-y-5"
                        >
                          {/* Cabecera del Trabajo Histórico: Taller, Fecha, Estado y Total */}
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-outline-variant/10">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-mono font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                                #{trabajosAnteriores.length - index}
                              </div>

                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${badge.cls}`}
                                  >
                                    <span className="material-symbols-outlined text-[13px]">{badge.icon}</span>
                                    {badge.label}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-on-surface-variant">
                                    <span className="material-symbols-outlined text-[14px]">event</span>
                                    {formatFechaTrabajo(item.created_at)}
                                  </span>
                                </div>

                                <h4 className="text-base sm:text-lg font-black text-on-surface flex items-center gap-1.5 flex-wrap">
                                  <span className="material-symbols-outlined text-base text-primary shrink-0">store</span>
                                  <span>Atendido en: {item.taller_nombre}</span>
                                </h4>

                                {item.taller_telefono && (
                                  <p className="text-xs text-on-surface-variant font-mono">
                                    Contacto del taller: {item.taller_telefono}
                                  </p>
                                )}
                              </div>
                            </div>

                            {!esCancelado && (
                              <div className="flex sm:flex-col items-center sm:items-end justify-between bg-surface-container-low sm:bg-transparent p-3 sm:p-0 rounded-xl shrink-0">
                                <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                                  Importe del Trabajo
                                </span>
                                <span className="text-xl sm:text-2xl font-mono font-black text-emerald-700">
                                  Bs. {Number(item.total_calculado || 0).toFixed(2)}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Etapas por las que pasó el vehículo en esta visita */}
                          {!esCancelado ? (
                            <div className="bg-surface-container-low px-3 py-3.5 sm:px-5 rounded-2xl border border-outline-variant/10">
                              <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-3">
                                Etapas Completadas en esta Atención
                              </p>
                              <div className="relative flex justify-between items-start gap-1">
                                <div className="absolute top-3.5 left-5 right-5 sm:left-10 sm:right-10 h-0.5 bg-emerald-400 z-0" />
                                {ETAPAS_FLUJO.map(step => (
                                  <div key={step.key} className="relative z-10 flex flex-col items-center flex-1 min-w-0">
                                    <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center mb-1 shadow-sm">
                                      <span className="material-symbols-outlined text-[13px]">check</span>
                                    </div>
                                    <span className="text-[9px] sm:text-[10px] text-center uppercase tracking-wider font-bold text-emerald-800 leading-tight px-0.5">
                                      <span className="sm:hidden">{step.shortLabel}</span>
                                      <span className="hidden sm:inline">{step.fullLabel}</span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold">
                              Esta orden fue cancelada durante la revisión inicial.
                              {item.motivo_cancelacion ? ` Motivo registrado: "${item.motivo_cancelacion}".` : ''}
                            </div>
                          )}

                          {/* Información detallada del trabajo realizado (Servicios + Repuestos) */}
                          {!esCancelado && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 space-y-2">
                                <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-sm text-primary">handyman</span>
                                  Trabajos y Servicios Realizados
                                </p>
                                {item.servicios.length > 0 ? (
                                  <ul className="divide-y divide-outline-variant/10">
                                    {item.servicios.map(s => (
                                      <li key={s.id} className="py-1.5 flex justify-between items-start gap-2 text-xs">
                                        <div className="min-w-0">
                                          <span className="text-[10px] font-black uppercase text-primary block">
                                            {s.categoria}
                                          </span>
                                          <span className="font-bold text-on-surface">{s.nombre_servicio}</span>
                                          {s.cobra_por_punto && (
                                            <span className="block text-[11px] text-blue-700 font-semibold">
                                              {s.cantidad_puntos} punto(s)
                                              {s.puntos_marcados.length > 0 ? `: ${s.puntos_marcados.join(', ')}` : ''}
                                            </span>
                                          )}
                                        </div>
                                        <span className="font-mono font-black text-on-surface shrink-0">
                                          Bs. {Number(s.subtotal).toFixed(2)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : Number(item.mano_obra_costo) > 0 ? (
                                  <div className="flex justify-between items-center text-xs py-1.5">
                                    <span className="font-bold text-on-surface">
                                      Servicio Técnico / Mano de Obra General
                                    </span>
                                    <span className="font-mono font-black text-on-surface">
                                      Bs. {Number(item.mano_obra_costo).toFixed(2)}
                                    </span>
                                  </div>
                                ) : (
                                  <p className="text-xs text-on-surface-variant">
                                    Revisión y diagnóstico técnico general en bahía.
                                  </p>
                                )}
                              </div>

                              <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 space-y-2">
                                <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-sm text-blue-600">inventory_2</span>
                                  Repuestos e Insumos Instalados
                                </p>
                                {item.repuestos.length > 0 ? (
                                  <ul className="divide-y divide-outline-variant/10">
                                    {item.repuestos.map(r => (
                                      <li key={r.id} className="py-1.5 flex justify-between items-start gap-2 text-xs">
                                        <span className="font-bold text-on-surface min-w-0">
                                          <strong className="font-mono text-primary">{r.cantidad}x</strong>{' '}
                                          {r.descripcion}
                                        </span>
                                        <span className="font-mono font-black text-on-surface shrink-0">
                                          Bs. {Number(r.subtotal).toFixed(2)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-on-surface-variant">
                                    No requirió reemplazo de autopartes adicionales.
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Pie de tarjeta histórica */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-outline-variant/10">
                            <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                              {item.foto_principal && (
                                <img
                                  src={item.foto_principal}
                                  alt="Evidencia"
                                  className="w-9 h-9 rounded-lg object-cover border border-outline-variant/20 shrink-0"
                                />
                              )}
                              <span>
                                Acta de ingreso:{' '}
                                <strong className="text-on-surface">
                                  {item.sin_defectos_ingreso
                                    ? 'Sin daños previos'
                                    : `${item.inspeccion_ingreso?.length || 0} detalle(s)`}
                                </strong>
                                {item.total_fotos > 0 ? ` • ${item.total_fotos} foto(s)` : ''}
                              </span>
                            </div>

                            <Link
                              href={`/consulta/${item.id}/${placaUrlSafe}`}
                              className="w-full sm:w-auto justify-center px-4 py-2 rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-xs font-black transition-colors flex items-center gap-1.5"
                            >
                              <span className="material-symbols-outlined text-sm">visibility</span>
                              Ver Expediente Completo
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Features Bento Grid */}
        <section className="py-14 sm:py-24 bg-surface-container-low">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="mb-10 sm:mb-16 text-center max-w-2xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-on-surface mb-3 sm:mb-4">Ingeniería para la Confianza</h2>
              <p className="text-sm sm:text-base text-on-surface-variant">Ya sea de dos o cuatro ruedas, eliminamos la incertidumbre con seguimiento minucioso.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 h-auto lg:h-[600px]">
              {/* Comprehensive Dashboard */}
              <motion.div 
                className="md:col-span-8 bg-surface-container-lowest p-5 sm:p-8 rounded-2xl flex flex-col justify-between relative overflow-hidden group"
                whileHover={{ y: -5 }}
                transition={bounceTransition}
              >
                <div className="relative z-10">
                  <div className="w-12 h-12 bg-primary-container/10 rounded-lg flex items-center justify-center mb-6">
                    <span className="material-symbols-outlined text-on-primary-container" data-icon="dashboard">dashboard</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">Información Clara y Financiera</h3>
                  <p className="text-on-surface-variant max-w-md">Consulta qué piezas hemos cambiado y visualiza cómo evoluciona la cotización técnica aprobada.</p>
                </div>
                <div className="mt-8 relative h-48 md:h-64 rounded-xl overflow-hidden border border-outline-variant/10">
                  <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAwcKQ88R9cX6_GynExDSZjAQJ4h9rXH-eQEBCHvb6KdxLdnFaVLiqc70TFTtUHHOiS3jewOSETdQSHxg3l4YtQS3cvQ4deYHB3GTrpkT5PVFGoCeOF6GqgcUsQ2GLm4A_RO1VB2YSYtOnS5tiHnj1AKTYlOqiviPsGRC0na_AdM0uM1CK2THNPOb7x9c040-T7VDPAzcXHAhUc5kPBEVRfKt4t3LUSilMRhiMbpg6FXWkuux8hLB0_ddWX67CGUQIVQ96WgscPTRQ" className="w-full h-full object-cover grayscale opacity-50 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700" alt="Diagnóstico técnico vehicular" />
                </div>
              </motion.div>

              {/* Vehicle Management */}
              <motion.div 
                className="md:col-span-4 bg-tertiary text-on-tertiary p-8 rounded-2xl flex flex-col justify-between"
                whileHover={{ y: -5 }}
                transition={bounceTransition}
              >
                <div>
                  <div className="w-12 h-12 bg-on-tertiary/10 rounded-lg flex items-center justify-center mb-6">
                    <span className="material-symbols-outlined text-on-tertiary" data-icon="two_wheeler">two_wheeler</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">Historial de Flota</h3>
                  <p className="text-on-tertiary/70">Asignamos un registro completo mediante placa para acceso 100% encriptado e invisible a terceros.</p>
                </div>
                <ul className="mt-8 space-y-4">
                  <li className="flex items-center gap-3 text-sm"><span className="material-symbols-outlined text-on-tertiary-container" data-icon="check_circle">check_circle</span> Protección IDOR</li>
                  <li className="flex items-center gap-3 text-sm"><span className="material-symbols-outlined text-on-tertiary-container" data-icon="check_circle">check_circle</span> RLS Aislado</li>
                </ul>
              </motion.div>
            </div>
          </div>
        </section>
      </main>

      {/* Pie de Página en Español con Botones Funcionales */}
      <footer className="bg-slate-900 w-full py-10 sm:py-12 px-4 sm:px-8 border-t border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-7xl mx-auto items-end">
          <div>
            <span className="text-lg font-black text-white block mb-3">Mecánico Pro — Talleres «ROY»</span>
            <p className="text-slate-400 text-sm mb-5 max-w-md">
              Plataforma integral para diagnóstico automotriz y de motocicletas, seguimiento transparente por placa y gestión multisucursal en La Paz, Bolivia.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-base">search</span>
                Consultar mi Placa
              </button>
              <button
                type="button"
                onClick={() => setInfoModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-base">location_on</span>
                Ubicación y Atención
              </button>
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-black flex items-center gap-1.5 transition-opacity hover:opacity-90"
              >
                <span className="material-symbols-outlined text-base">login</span>
                Acceso Personal
              </Link>
            </div>
          </div>
          <div className="flex flex-col gap-4 md:text-right text-left mt-6 md:mt-0">
            <p className="text-xs text-slate-500 mt-auto">
              © 2026 Mecánico Pro — Cadena de Talleres «ROY». Todos los derechos reservados.
            </p>
          </div>
        </div>
      </footer>

      {infoModalOpen && (
        <div
          onClick={() => setInfoModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900">Cadena de Talleres «ROY»</h3>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p><strong>Dirección Principal:</strong> Calle Esteban Arce N° 2285, Zona San Antonio — La Paz, Bolivia.</p>
              <p><strong>Servicios:</strong> Mecánica general, mantenimiento preventivo, diagnóstico electrónico y venta de repuestos e insumos.</p>
              <p><strong>Horario:</strong> Lunes a Sábado de 08:00 a 18:30.</p>
            </div>
            <button
              type="button"
              onClick={() => setInfoModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

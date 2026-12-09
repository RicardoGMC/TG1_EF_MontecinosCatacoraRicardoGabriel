'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidDecimalKeys,
  blockInvalidIntegerKeys,
  sanitizeDecimal,
  sanitizeInteger,
  sanitizeGeneralText,
  validateCurrency,
  validatePositiveInt,
  validateRequiredText
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import VehicleDamageInspector from '@/components/VehicleDamageInspector'
import QrPagoBox from '@/components/QrPagoBox'
import Link from 'next/link'
import Swal from 'sweetalert2'

interface TarifarioItem {
  id: string
  categoria: string
  nombre_servicio: string
  precio: number
  cobra_por_punto: boolean
  puntos_sugeridos: string[]
}

interface OrdenServicioRow {
  id: string
  orden_id: string
  tarifario_id: string | null
  categoria: string
  nombre_servicio: string
  precio_unitario: number
  cobra_por_punto: boolean
  cantidad_puntos: number
  puntos_marcados: string[]
  subtotal: number
}

export default function DetalleOrdenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [orden, setOrden] = useState<any>(null)
  const [repuestos, setRepuestos] = useState<any[]>([])
  const [inventario, setInventario] = useState<any[]>([])
  const [tarifario, setTarifario] = useState<TarifarioItem[]>([])
  const [ordenServicios, setOrdenServicios] = useState<OrdenServicioRow[]>([])
  const [miRol, setMiRol] = useState('')
  const [busquedaTarifa, setBusquedaTarifa] = useState('')
  const [showInspeccion, setShowInspeccion] = useState(false)
  const [busyServiceId, setBusyServiceId] = useState<string | null>(null)
  const [metodoCobroOrden, setMetodoCobroOrden] = useState('efectivo')
  const [tallerQrUrl, setTallerQrUrl] = useState<string | null>(null)
  const [tallerNombreOrden, setTallerNombreOrden] = useState('')

  const [loading, setLoading] = useState(true)

  // Repuesto externo / torno (con validación secuencial en tiempo real)
  const [customDesc, setCustomDesc] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [customQty, setCustomQty] = useState('')
  const [customTouched, setCustomTouched] = useState({ desc: false, price: false, qty: false })

  const descCheck = validateRequiredText(customDesc, 'La descripción del ítem', 3, true)
  const priceLocked = !descCheck.valid
  const priceCheck = validateCurrency(customPrice, 'El costo unitario', false)
  const qtyLocked = priceLocked || !priceCheck.valid
  const qtyCheck = validatePositiveInt(customQty, 'La cantidad', 1, 9999)
  const canAddCustom = descCheck.valid && priceCheck.valid && qtyCheck.valid

  useEffect(() => {
    fetchData()
  }, [id])

  // Sincronizar en tiempo real el stock de inventario (cuando Caja POS o Bóveda descuentan/suman piezas)
  useEffect(() => {
    if (!orden?.taller_id) return
    const channel = supabase
      .channel(`orden_inv_${orden.taller_id}_${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventario', filter: `taller_id=eq.${orden.taller_id}` },
        async () => {
          const { data: inv } = await supabase
            .from('inventario')
            .select('*')
            .eq('taller_id', orden.taller_id)
            .order('nombre_pieza', { ascending: true })
          if (inv) setInventario(inv)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [orden?.taller_id, id])

  const fetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: me } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
      if (me) setMiRol(me.rol)
    }

    const { data: ord } = await supabase
      .from('ordenes_trabajo')
      .select('*, evidencias(*), talleres(nombre, qr_pago_url)')
      .eq('id', id)
      .single()
    if (ord) {
      setOrden(ord)
      setMetodoCobroOrden(ord.metodo_pago === 'qr' ? 'qr' : 'efectivo')
      setTallerNombreOrden(ord.talleres?.nombre || '')
      setTallerQrUrl(ord.talleres?.qr_pago_url || null)

      const [{ data: rep }, { data: inv }, { data: tar }, { data: ordSrv }] = await Promise.all([
        supabase.from('repuestos').select('*').eq('orden_id', id).order('created_at', { ascending: true }),
        supabase.from('inventario').select('*').eq('taller_id', ord.taller_id).order('nombre_pieza', { ascending: true }),
        supabase
          .from('tarifario_servicios')
          .select('*')
          .eq('taller_id', ord.taller_id)
          .eq('activo', true)
          .order('categoria', { ascending: true })
          .order('nombre_servicio', { ascending: true }),
        supabase.from('orden_servicios').select('*').eq('orden_id', id).order('created_at', { ascending: true })
      ])

      if (rep) setRepuestos(rep)
      if (inv) setInventario(inv)
      if (tar) {
        setTarifario(
          tar.map((t: any) => ({
            ...t,
            puntos_sugeridos: Array.isArray(t.puntos_sugeridos) ? t.puntos_sugeridos : []
          }))
        )
      }
      if (ordSrv) {
        setOrdenServicios(
          ordSrv.map((s: any) => ({
            ...s,
            puntos_marcados: Array.isArray(s.puntos_marcados) ? s.puntos_marcados : []
          }))
        )
      }
    }

    setLoading(false)
  }

  const handleUpdateEstado = async (nuevoEstado: string) => {
    const updatePayload: Record<string, any> = { estado: nuevoEstado }
    if (nuevoEstado === 'entregado' || nuevoEstado === 'listo') {
      updatePayload.metodo_pago = metodoCobroOrden
    }
    await supabase.from('ordenes_trabajo').update(updatePayload).eq('id', id)
    fetchData()
  }

  const handleChangeMetodoCobroOrden = async (nuevoMetodo: string) => {
    setMetodoCobroOrden(nuevoMetodo)
    await supabase.from('ordenes_trabajo').update({ metodo_pago: nuevoMetodo }).eq('id', id)
  }

  const handleCancelOrder = async () => {
    const { value: motivo } = await Swal.fire({
      title: 'Cancelar Orden',
      input: 'textarea',
      inputLabel: 'Motivo de Cancelación',
      inputPlaceholder: 'El cliente no aprobó el presupuesto...',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, Cancelar',
      inputValidator: (value) => {
        const check = validateRequiredText(value || '', 'El motivo de cancelación', 5, true)
        if (!check.valid) return check.error
      }
    })

    if (motivo) {
      // Devolver al stock cualquier repuesto de inventario asignado a la orden antes de cancelarla
      await supabase.from('repuestos').delete().eq('orden_id', id)
      await supabase.from('ordenes_trabajo').update({ estado: 'cancelado', motivo_cancelacion: motivo.trim() }).eq('id', id)
      fetchData()
      Swal.fire('Cancelado', 'La orden fue dada de baja y las autopartes asignadas volvieron al stock.', 'success')
    }
  }

  // =========================================================
  // MANO DE OBRA AUTOMÁTICA MEDIANTE CHECKS DEL TARIFARIO
  // =========================================================
  const handleToggleServicio = async (srv: TarifarioItem) => {
    setBusyServiceId(srv.id)
    const existente = ordenServicios.find(os => os.tarifario_id === srv.id)

    if (existente) {
      await supabase.from('orden_servicios').delete().eq('id', existente.id)
    } else {
      const initialPuntos =
        srv.cobra_por_punto && srv.puntos_sugeridos.length > 0 ? [srv.puntos_sugeridos[0]] : []
      const qtyPuntos = 1
      const subtotal = Number(srv.precio) * qtyPuntos

      await supabase.from('orden_servicios').insert({
        orden_id: id,
        tarifario_id: srv.id,
        categoria: srv.categoria,
        nombre_servicio: srv.nombre_servicio,
        precio_unitario: Number(srv.precio),
        cobra_por_punto: srv.cobra_por_punto,
        cantidad_puntos: qtyPuntos,
        puntos_marcados: initialPuntos,
        subtotal
      })
    }

    await fetchData()
    setBusyServiceId(null)
  }

  // Marcar / Desmarcar un punto específico en servicios por punto (ej. Revisión Eléctrica)
  const handleTogglePuntoEspecifico = async (osRow: OrdenServicioRow, puntoNombre: string) => {
    setBusyServiceId(osRow.tarifario_id || osRow.id)
    const yaMarcado = osRow.puntos_marcados.includes(puntoNombre)
    const nextPuntos = yaMarcado
      ? osRow.puntos_marcados.filter(p => p !== puntoNombre)
      : [...osRow.puntos_marcados, puntoNombre]

    if (nextPuntos.length === 0) {
      // Si desmarca el último punto, desmarca el servicio completo
      await supabase.from('orden_servicios').delete().eq('id', osRow.id)
    } else {
      const newQty = nextPuntos.length
      const newSubtotal = Number(osRow.precio_unitario) * newQty
      await supabase
        .from('orden_servicios')
        .update({
          puntos_marcados: nextPuntos,
          cantidad_puntos: newQty,
          subtotal: newSubtotal
        })
        .eq('id', osRow.id)
    }

    await fetchData()
    setBusyServiceId(null)
  }

  // Ajustar cantidad numérica de puntos (+ / -)
  const handleChangeCantidadPuntos = async (osRow: OrdenServicioRow, delta: number) => {
    const nextQty = osRow.cantidad_puntos + delta
    setBusyServiceId(osRow.tarifario_id || osRow.id)

    if (nextQty <= 0) {
      await supabase.from('orden_servicios').delete().eq('id', osRow.id)
    } else {
      await supabase
        .from('orden_servicios')
        .update({
          cantidad_puntos: nextQty,
          subtotal: Number(osRow.precio_unitario) * nextQty
        })
        .eq('id', osRow.id)
    }

    await fetchData()
    setBusyServiceId(null)
  }

  // =========================================================
  // REPUESTOS Y DEVOLUCIÓN AUTOMÁTICA DE STOCK AL INVENTARIO
  // =========================================================
  const handleAddRepuestoLibre = async (e: React.FormEvent) => {
    e.preventDefault()
    setCustomTouched({ desc: true, price: true, qty: true })
    if (!canAddCustom) return
    await supabase.from('repuestos').insert({
      orden_id: id,
      descripcion: customDesc.trim(),
      precio: parseFloat(customPrice),
      cantidad: parseInt(customQty, 10)
    })
    setCustomDesc('')
    setCustomPrice('')
    setCustomQty('')
    setCustomTouched({ desc: false, price: false, qty: false })
    fetchData()
  }

  const handleAddRepuestoInventario = async (invItem: any) => {
    if (invItem.cantidad_stock <= 0) {
      Swal.fire('Sin Stock', 'Esta pieza se agotó en el inventario.', 'error')
      return
    }

    const existe = repuestos.find(r => r.inventario_id === invItem.id)
    if (existe) {
      const { error } = await supabase.from('repuestos').update({ cantidad: Number(existe.cantidad) + 1 }).eq('id', existe.id)
      if (error) Swal.fire('Stock insuficiente', error.message, 'warning')
    } else {
      const { error } = await supabase.from('repuestos').insert({
        orden_id: id,
        inventario_id: invItem.id,
        descripcion: invItem.nombre_pieza,
        precio: invItem.precio_venta,
        costo_unitario: Number(invItem.precio_compra || 0),
        cantidad: 1
      })
      if (error) Swal.fire('Stock insuficiente', error.message, 'warning')
    }
    fetchData()
  }

  const handleDecreaseOrRemoveRepuesto = async (rep: any, removeAll = false) => {
    const esDeInventario = Boolean(rep.inventario_id)
    if (!removeAll && Number(rep.cantidad) > 1) {
      await supabase.from('repuestos').update({ cantidad: Number(rep.cantidad) - 1 }).eq('id', rep.id)
    } else {
      await supabase.from('repuestos').delete().eq('id', rep.id)
    }

    await fetchData()

    if (esDeInventario) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: removeAll
          ? `Se devolvieron ${rep.cantidad} ud(s) al stock de inventario.`
          : 'Se devolvió 1 unidad al stock de inventario.',
        showConfirmButton: false,
        timer: 2000
      })
    }
  }

  const sendWhatsApp = () => {
    if (!orden) return
    const msj = `Hola ${orden.cliente_nombre}, tu vehículo patente ${orden.placa} ya está *LISTO* para ser recogido en el Taller.\nEl total presupuestado facturado es de: *Bs. ${Number(orden.total_calculado).toFixed(2)}*.\n¡Te esperamos!`
    const phone = (orden.cliente_tel || '').replace(/[^0-9]/g, '')
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msj)}`, '_blank')
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl">sync</span></div>
  if (!orden) return <div className="p-8 font-bold text-error">Orden no hallada.</div>

  const isListo = orden.estado === 'listo'
  const isRevision = orden.estado === 'revision'
  const isReparando = orden.estado === 'reparacion'
  const isCancelado = orden.estado === 'cancelado'

  const defectosIngreso = Array.isArray(orden.inspeccion_ingreso) ? orden.inspeccion_ingreso : []
  const tarifarioFiltrado = tarifario.filter(
    t =>
      !busquedaTarifa.trim() ||
      t.nombre_servicio.toLowerCase().includes(busquedaTarifa.trim().toLowerCase()) ||
      t.categoria.toLowerCase().includes(busquedaTarifa.trim().toLowerCase())
  )
  const categoriasTarifario = Array.from(new Set(tarifarioFiltrado.map(t => t.categoria)))

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      <Link href="/admin/ordenes" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Volver al Kanban
      </Link>

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row gap-5 sm:gap-8 bg-surface-container-lowest p-4 sm:p-8 rounded-2xl border border-outline-variant/10 shadow-sm">
        <div className="md:w-1/3">
          {orden.evidencias && orden.evidencias[0] ? (
            <img src={orden.evidencias[0].url_foto} alt="Evidencia Ingreso" className="w-full h-44 sm:h-48 object-cover rounded-xl shadow-md border border-outline-variant/20" />
          ) : (
            <div className="w-full h-44 sm:h-48 bg-surface-container rounded-xl flex items-center justify-center">
              <span className="material-symbols-outlined text-outline text-4xl">no_photography</span>
            </div>
          )}
        </div>
        <div className="md:w-2/3 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${isCancelado ? 'bg-error-container text-error border-error/20' : 'bg-secondary-container text-on-secondary-container border-secondary/10'}`}>
                  {orden.estado}
                </span>
                <button
                  type="button"
                  onClick={() => setShowInspeccion(prev => !prev)}
                  className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-surface-container-high hover:bg-primary hover:text-on-primary transition-colors flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-xs">car_crash</span>
                  {showInspeccion ? 'Ocultar Inspección Ingreso' : `Ver Inspección Ingreso (${defectosIngreso.length})`}
                </button>
              </div>
              <span className="font-mono text-outline-variant text-[10px] uppercase font-bold">ID: {orden.id.split('-')[0]}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tighter text-on-surface uppercase font-mono mb-2">{orden.placa}</h1>
            <p className="text-sm sm:text-lg font-medium text-on-surface-variant flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="material-symbols-outlined text-sm">person</span> {orden.cliente_nombre} <span className="opacity-40">/</span> <span className="material-symbols-outlined text-sm">perm_phone_msg</span> {orden.cliente_tel}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 sm:gap-4 border-t border-outline-variant/10 pt-4 mt-4">
            {isRevision && (
              <>
                <button onClick={() => handleUpdateEstado('reparacion')} className="w-full sm:w-auto justify-center px-6 py-2.5 bg-primary text-on-primary rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">build</span> Pasar a Reparación
                </button>
                <button onClick={handleCancelOrder} className="w-full sm:w-auto justify-center px-6 py-2.5 bg-error/10 text-error hover:bg-error hover:text-white transition-colors rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 sm:ml-auto">
                  <span className="material-symbols-outlined text-sm">cancel</span> Cancelar Orden
                </button>
              </>
            )}
            {isReparando && (
              <button onClick={() => handleUpdateEstado('listo')} className="w-full sm:w-auto justify-center px-6 py-2.5 bg-green-600 text-white rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2">
                <span className="material-symbols-outlined text-sm">check_circle</span> Marcar como Listo
              </button>
            )}
            {isListo && (
              <>
                <button onClick={sendWhatsApp} className="w-full sm:w-auto justify-center px-6 py-2.5 bg-[#25D366] text-white rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 shadow-lg shadow-green-600/20 hover:scale-[1.02]">
                  <span className="material-symbols-outlined text-sm">chat</span> Notificar (WhatsApp)
                </button>
                <button onClick={() => handleUpdateEstado('entregado')} className="w-full sm:w-auto justify-center px-6 py-2.5 bg-surface-container-high text-on-surface-variant hover:text-on-surface border hover:border-outline rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 sm:ml-auto">
                  Finalizar / Entregado
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Panel desplegable con el Diagrama de Inspección Visual del Ingreso */}
      {showInspeccion && (
        <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/15 shadow-sm">
          <h3 className="text-lg font-black text-on-surface mb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">fact_check</span>
            Acta Visual de Defectos Preexistentes al Ingreso
          </h3>
          <VehicleDamageInspector
            tipoVehiculo={orden.tipo_vehiculo === 'moto' ? 'moto' : 'auto'}
            sinDefectos={Boolean(orden.sin_defectos_ingreso)}
            defectos={defectosIngreso}
            readOnly
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        {/* Lado A (7 cols): Tarifario Oficial con Checks + Resumen de Factura */}
        <div className="lg:col-span-7 space-y-6">
          {/* Selector de Servicios por Check (Tarifario Oficial) */}
          {!isCancelado && (
            <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/15 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-outline-variant/10">
                <div>
                  <h3 className="text-xl font-black text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">fact_check</span>
                    Tarifario de Mano de Obra (Cobro Automático)
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium">
                    Marca con un check los trabajos realizados. En servicios por punto se sumará cada punto revisado.
                  </p>
                </div>
                <Link
                  href="/admin/tarifario"
                  className="text-xs font-black text-primary hover:underline flex items-center gap-1 shrink-0"
                >
                  <span className="material-symbols-outlined text-sm">
                    {miRol === 'admin' || miRol === 'jefe' ? 'settings' : 'visibility'}
                  </span>
                  {miRol === 'admin' || miRol === 'jefe' ? 'Editar Tarifario' : 'Consultar Tarifario'}
                </Link>
              </div>

              {tarifario.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-outline-variant/40 text-center space-y-2">
                  <p className="text-sm font-bold text-on-surface">No hay servicios configurados en el Tarifario de este taller.</p>
                  {(miRol === 'admin' || miRol === 'jefe') && (
                    <Link
                      href="/admin/tarifario"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-black"
                    >
                      <span className="material-symbols-outlined text-sm">add_task</span>
                      Crear Tarifario de Servicios
                    </Link>
                  )}
                </div>
              ) : (
                <>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
                    <input
                      type="text"
                      value={busquedaTarifa}
                      onChange={e => setBusquedaTarifa(sanitizeGeneralText(e.target.value, 60))}
                      placeholder="Filtrar servicio del tarifario..."
                      className="w-full pl-9 pr-3 py-2 bg-surface-container-low border border-outline-variant/20 rounded-lg text-xs font-bold outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1 custom-scrollbar">
                    {categoriasTarifario.map(cat => {
                      const items = tarifarioFiltrado.filter(t => t.categoria === cat)
                      return (
                        <div key={cat} className="border border-outline-variant/20 rounded-xl overflow-hidden">
                          <div className="bg-slate-900 text-white px-4 py-2 text-[10px] font-black uppercase tracking-widest">
                            {cat}
                          </div>
                          <div className="divide-y divide-outline-variant/10">
                            {items.map(srv => {
                              const marcado = ordenServicios.find(os => os.tarifario_id === srv.id)
                              const isBusy = busyServiceId === srv.id

                              return (
                                <div
                                  key={srv.id}
                                  className={`p-3.5 transition-colors ${marcado ? 'bg-emerald-50/50' : 'hover:bg-surface-container-low'}`}
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <label className="flex items-start gap-3 cursor-pointer flex-1">
                                      <input
                                        type="checkbox"
                                        disabled={isBusy}
                                        checked={Boolean(marcado)}
                                        onChange={() => handleToggleServicio(srv)}
                                        className="w-5 h-5 mt-0.5 rounded text-primary focus:ring-primary cursor-pointer"
                                      />
                                      <div>
                                        <p className="text-sm font-bold text-on-surface leading-snug">
                                          {srv.nombre_servicio}
                                        </p>
                                        {srv.cobra_por_punto && (
                                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black uppercase">
                                            Cobro por punto (Bs. {Number(srv.precio).toFixed(2)} c/pto)
                                          </span>
                                        )}
                                      </div>
                                    </label>

                                    <div className="text-right font-mono font-black text-xs sm:text-sm text-emerald-700 shrink-0">
                                      {marcado ? (
                                        <span>Bs. {Number(marcado.subtotal).toFixed(2)}</span>
                                      ) : (
                                        <span className="text-on-surface-variant">
                                          Bs. {Number(srv.precio).toFixed(2)}
                                          {srv.cobra_por_punto ? '/pto' : ''}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Sub-panel de Puntos Revisados cuando cobra_por_punto = true y está marcado */}
                                  {marcado && srv.cobra_por_punto && (
                                    <div className="mt-3 ml-0 sm:ml-8 p-3 rounded-xl bg-white border border-blue-200 space-y-2.5">
                                      {srv.puntos_sugeridos.length > 0 && (
                                        <div>
                                          <p className="text-[10px] font-black uppercase tracking-wider text-blue-800 mb-1.5">
                                            Marca los puntos revisados (se suma Bs. {Number(srv.precio).toFixed(2)} por cada punto):
                                          </p>
                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            {srv.puntos_sugeridos.map(pt => {
                                              const ptChecked = marcado.puntos_marcados.includes(pt)
                                              return (
                                                <label
                                                  key={pt}
                                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-all ${
                                                    ptChecked
                                                      ? 'bg-blue-600 text-white border-blue-600'
                                                      : 'bg-surface-container-low text-on-surface border-outline-variant/30'
                                                  }`}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    disabled={isBusy}
                                                    checked={ptChecked}
                                                    onChange={() => handleTogglePuntoEspecifico(marcado, pt)}
                                                    className="rounded text-blue-600"
                                                  />
                                                  <span className="truncate">{pt}</span>
                                                </label>
                                              )
                                            })}
                                          </div>
                                        </div>
                                      )}

                                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                        <span className="text-xs font-bold text-slate-700">
                                          Total puntos cobrados: <b>{marcado.cantidad_puntos}</b> × Bs. {Number(marcado.precio_unitario).toFixed(2)}
                                        </span>
                                        <div className="inline-flex items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleChangeCantidadPuntos(marcado, -1)}
                                            className="w-6 h-6 rounded bg-surface-container-highest font-black text-xs hover:bg-error hover:text-white"
                                          >
                                            -
                                          </button>
                                          <span className="font-mono font-black text-xs">{marcado.cantidad_puntos}</span>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleChangeCantidadPuntos(marcado, 1)}
                                            className="w-6 h-6 rounded bg-blue-600 text-white font-black text-xs hover:bg-blue-700"
                                          >
                                            +
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Resumen de Presupuesto Autorizado */}
          <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm space-y-5">
            <h3 className="text-xl sm:text-2xl font-black text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">receipt_long</span>
              Liquidación Automática de la Orden
            </h3>

            {/* Servicios de Mano de Obra */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
                  Mano de Obra Aplicada
                </h4>
                <span className="font-mono font-black text-sm text-on-surface">
                  Bs. {Number(orden.mano_obra_costo || 0).toFixed(2)}
                </span>
              </div>
              {ordenServicios.length === 0 ? (
                <p className="text-xs text-outline border border-dashed border-outline-variant/30 rounded-lg p-3 text-center">
                  Ningún servicio del tarifario marcado aún.
                </p>
              ) : (
                <ul className="space-y-2">
                  {ordenServicios.map(s => (
                    <li key={s.id} className="flex justify-between items-start sm:items-center gap-2 bg-surface-container-low p-2.5 rounded-lg text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-on-surface">{s.nombre_servicio}</span>
                        {s.cobra_por_punto && (
                          <span className="ml-2 text-blue-700 font-black">
                            ({s.cantidad_puntos} pto{s.cantidad_puntos > 1 ? 's' : ''})
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-black text-on-surface shrink-0">Bs. {Number(s.subtotal).toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Repuestos */}
            <div>
              <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant mb-2">
                Repuestos / Autopartes Asignadas
              </h4>
              {repuestos.length === 0 ? (
                <p className="text-xs text-outline border border-dashed border-outline-variant/30 rounded-lg p-3 text-center">
                  Aún no hay repuestos cargados a esta orden.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {repuestos.map(r => (
                    <li key={r.id} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 bg-surface-container-low p-3 rounded-lg border border-outline-variant/10">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-on-surface">
                          {r.descripcion}{' '}
                          <span className="text-xs text-on-surface-variant font-mono font-black">x{r.cantidad}</span>
                        </p>
                        {r.inventario_id && (
                          <span className="text-[9px] uppercase tracking-widest text-emerald-700 font-black">
                            Inventario (al quitar vuelve al stock)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                        <span className="text-sm font-mono font-black text-on-surface mr-1">
                          Bs. {(Number(r.precio) * Number(r.cantidad)).toFixed(2)}
                        </span>
                        {!isCancelado && Number(r.cantidad) > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDecreaseOrRemoveRepuesto(r, false)}
                            title="Devolver 1 unidad al stock"
                            className="px-2 py-1 rounded bg-surface-container-highest text-xs font-black hover:bg-amber-100 text-slate-700"
                          >
                            -1
                          </button>
                        )}
                        {!isCancelado && (
                          <button
                            type="button"
                            onClick={() => handleDecreaseOrRemoveRepuesto(r, true)}
                            title="Quitar ítem y devolver unidades al inventario"
                            className="p-1 text-error hover:bg-error/10 rounded transition-colors"
                          >
                            <span className="material-symbols-outlined text-base">delete</span>
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-primary/5 p-4 rounded-xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 border border-primary/15">
              <span className="font-black text-on-surface uppercase tracking-widest text-xs sm:text-sm">Costo Total Orden</span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-primary">Bs. {Number(orden.total_calculado || 0).toFixed(2)}</span>
            </div>

            {!isCancelado && (
              <div className="pt-3 border-t border-outline-variant/15 space-y-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1.5">
                    Método de Cobro del Servicio
                  </label>
                  <select
                    value={metodoCobroOrden}
                    onChange={e => handleChangeMetodoCobroOrden(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/25 rounded-xl text-sm font-bold text-on-surface outline-none focus:border-primary"
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="qr">Transferencia QR</option>
                  </select>
                </div>

                {metodoCobroOrden === 'qr' && orden.taller_id && (
                  <QrPagoBox
                    tallerId={orden.taller_id}
                    tallerNombre={tallerNombreOrden}
                    qrUrl={tallerQrUrl}
                    montoCobrar={Number(orden.total_calculado || 0)}
                    canEditQr={miRol === 'admin' || miRol === 'jefe'}
                    onQrUpdated={url => setTallerQrUrl(url)}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Lado B (5 cols): Autopartes de Inventario + Repuesto Externo */}
        <div className="lg:col-span-5 space-y-6">
          {isCancelado ? (
            <div className="bg-error-container text-error p-6 rounded-2xl border border-error/20 shadow-sm">
              <h3 className="text-lg font-black flex items-center gap-2 mb-2">
                <span className="material-symbols-outlined">block</span> Orden Cancelada
              </h3>
              <p className="text-sm font-medium">Motivo: {orden.motivo_cancelacion}</p>
            </div>
          ) : (
            <>
              {/* Inventario Rápido */}
              <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm">
                <h3 className="text-lg font-black text-on-surface flex items-center gap-2 mb-2">
                  <span className="material-symbols-outlined text-blue-600">inventory</span> Autopartes en Stock
                </h3>
                <p className="text-xs text-on-surface-variant font-medium mb-4">
                  Toca para asignar a la reparación. Si eliminas la pieza de la orden, las unidades regresan automáticamente al stock.
                </p>

                {inventario.length === 0 ? (
                  <p className="text-sm text-outline border border-dashed border-outline-variant/30 rounded-lg p-4 text-center">
                    No hay piezas registradas en el inventario de este taller.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                    {inventario.map(inv => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => handleAddRepuestoInventario(inv)}
                        disabled={inv.cantidad_stock <= 0}
                        className="text-left bg-surface-container hover:bg-surface-container-high transition-colors p-3 rounded-lg border border-outline-variant/20 disabled:opacity-50 disabled:grayscale group"
                      >
                        <p className="text-xs font-bold text-on-surface group-hover:text-primary leading-tight truncate">
                          {inv.nombre_pieza}
                        </p>
                        <div className="flex justify-between items-end mt-2">
                          <span className="text-[11px] font-black text-green-700 font-mono">Bs. {Number(inv.precio_venta).toFixed(2)}</span>
                          <span className="text-[10px] text-on-surface-variant font-black">Stock: {inv.cantidad_stock}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Repuesto Externo / Torno */}
              <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm border-l-4 border-l-secondary-container">
                <h3 className="text-lg font-black text-on-surface mb-4">Repuesto Externo / Torno</h3>
                <form onSubmit={handleAddRepuestoLibre} noValidate className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">1. Descripción del Ítem *</label>
                    <input
                      required
                      type="text"
                      value={customDesc}
                      onChange={e => {
                        setCustomDesc(sanitizeGeneralText(e.target.value))
                        setCustomTouched(prev => ({ ...prev, desc: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                        { touched: customTouched.desc, hasValue: customDesc.length > 0, valid: descCheck.valid }
                      )}
                      placeholder="Ej: Rectificado de culata"
                    />
                    <FieldFeedback
                      touched={customTouched.desc}
                      hasValue={customDesc.length > 0}
                      valid={descCheck.valid}
                      error={descCheck.error}
                      validText="Descripción válida"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">2. Costo Unitario (Bs.) *</label>
                      <input
                        required
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        disabled={priceLocked}
                        onKeyDown={blockInvalidDecimalKeys}
                        placeholder="Ej: 150.00"
                        value={customPrice}
                        onChange={e => {
                          setCustomPrice(sanitizeDecimal(e.target.value))
                          setCustomTouched(prev => ({ ...prev, price: true }))
                        }}
                        className={getFieldClass(
                          'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                          { locked: priceLocked, touched: customTouched.price, hasValue: customPrice.length > 0, valid: priceCheck.valid }
                        )}
                      />
                      <FieldFeedback
                        locked={priceLocked}
                        lockedBy="Descripción del Ítem"
                        touched={customTouched.price}
                        hasValue={customPrice.length > 0}
                        valid={priceCheck.valid}
                        error={priceCheck.error}
                        validText="Precio válido"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">3. Cantidad (Entero) *</label>
                      <input
                        required
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        disabled={qtyLocked}
                        onKeyDown={blockInvalidIntegerKeys}
                        placeholder="Ej: 1"
                        value={customQty}
                        onChange={e => {
                          setCustomQty(sanitizeInteger(e.target.value, 4))
                          setCustomTouched(prev => ({ ...prev, qty: true }))
                        }}
                        className={getFieldClass(
                          'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                          { locked: qtyLocked, touched: customTouched.qty, hasValue: customQty.length > 0, valid: qtyCheck.valid }
                        )}
                      />
                      <FieldFeedback
                        locked={qtyLocked}
                        lockedBy="Costo Unitario (Bs.)"
                        touched={customTouched.qty}
                        hasValue={customQty.length > 0}
                        valid={qtyCheck.valid}
                        error={qtyCheck.error}
                        validText="Cantidad válida"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={!canAddCustom}
                    className="w-full py-2.5 bg-secondary text-on-secondary rounded-lg font-black tracking-tight text-xs uppercase hover:bg-on-secondary-fixed active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Agregar a Factura Manualmente
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 20px; }
      `}} />
    </div>
  )
}

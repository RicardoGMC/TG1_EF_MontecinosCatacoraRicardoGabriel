'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  sanitizeGeneralText,
  sanitizePersonName,
  validatePersonName,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import QrPagoBox from '@/components/QrPagoBox'
import Swal from 'sweetalert2'

interface CartItemPOS {
  ventaItemId: string
  inventarioId: string
  nombre_pieza: string
  precio_venta: number
  costo_unitario: number
  qty: number
}

export default function POSVentasPage() {
  const [userId, setUserId] = useState('')
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])
  const [tallerNombreActual, setTallerNombreActual] = useState('')
  const [tallerQrUrl, setTallerQrUrl] = useState<string | null>(null)
  const [showQrConfig, setShowQrConfig] = useState(false)

  const [inventario, setInventario] = useState<any[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [draftVentaId, setDraftVentaId] = useState<string | null>(null)
  const [cart, setCart] = useState<CartItemPOS[]>([])
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  const [cliente, setCliente] = useState('')
  const [metodoPago, setMetodoPago] = useState('')
  const [touched, setTouched] = useState({
    cliente: false,
    metodoPago: false
  })
  const [loading, setLoading] = useState(true)
  const [procesando, setProcesando] = useState(false)

  // Totales de Caja y Ganancia Estimada en vivo
  const totalCart = cart.reduce((acc, curr) => acc + curr.precio_venta * curr.qty, 0)
  const gananciaCart = cart.reduce(
    (acc, curr) => acc + (curr.precio_venta - curr.costo_unitario) * curr.qty,
    0
  )

  // Cadena de validación secuencial en tiempo real (Nota de Venta sin NIT/CI)
  const cartEmpty = cart.length === 0
  const clienteLocked = cartEmpty
  const clienteCheck = validatePersonName(cliente, 'El nombre del comprador')

  const pagoLocked = clienteLocked || !clienteCheck.valid
  const pagoCheck = validateSelect(metodoPago, 'un método de pago')

  const canCheckout = !cartEmpty && clienteCheck.valid && pagoCheck.valid && !procesando && !busyItemId

  const inventarioFiltrado = inventario.filter(inv =>
    inv.nombre_pieza?.toLowerCase().includes(busqueda.trim().toLowerCase())
  )

  useEffect(() => {
    fetchInit()
  }, [])

  // Cargar inventario + carrito activo en curso + suscripción Realtime al inventario
  useEffect(() => {
    if (!tallerId || !userId) return
    syncTallerSession(tallerId, userId)

    const channel = supabase
      .channel(`pos_inv_realtime_${tallerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventario', filter: `taller_id=eq.${tallerId}` },
        () => {
          loadInventarioOnly(tallerId)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [tallerId, userId])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p) {
      setRol(p.rol)
      if (p.rol === 'admin') {
        const { data: t } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
        if (t && t.length > 0) {
          setTalleres(t)
          setTallerId(t[0].id)
        } else {
          setLoading(false)
        }
      } else if (p.taller_id) {
        setTallerId(p.taller_id)
      } else {
        setLoading(false)
      }
    }
  }

  const loadInventarioOnly = async (targetTaller: string) => {
    const [{ data }, { data: tInfo }] = await Promise.all([
      supabase
        .from('inventario')
        .select('*')
        .eq('taller_id', targetTaller)
        .order('nombre_pieza', { ascending: true }),
      supabase
        .from('talleres')
        .select('nombre, qr_pago_url')
        .eq('id', targetTaller)
        .maybeSingle()
    ])
    if (data) setInventario(data)
    if (tInfo) {
      setTallerNombreActual(tInfo.nombre || '')
      setTallerQrUrl(tInfo.qr_pago_url || null)
    }
  }

  const syncTallerSession = async (targetTaller: string, uid: string) => {
    setLoading(true)
    await loadInventarioOnly(targetTaller)

    // Verificar si existe una preventa / carrito abierto en tiempo real para este cajero y taller
    const { data: openDraft } = await supabase
      .from('ventas_directas')
      .select('id')
      .eq('taller_id', targetTaller)
      .eq('creado_por', uid)
      .eq('estado', 'en_curso')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (openDraft?.id) {
      setDraftVentaId(openDraft.id)
      await reloadCartFromDB(openDraft.id)
    } else {
      setDraftVentaId(null)
      setCart([])
    }
    setLoading(false)
  }

  const reloadCartFromDB = async (ventaId: string) => {
    const { data: rows } = await supabase
      .from('ventas_items')
      .select('*')
      .eq('venta_id', ventaId)
      .order('id', { ascending: true })

    if (rows) {
      setCart(
        rows.map((r: any) => ({
          ventaItemId: r.id,
          inventarioId: r.inventario_id,
          nombre_pieza: r.descripcion,
          precio_venta: Number(r.precio_unitario || 0),
          costo_unitario: Number(r.costo_unitario || 0),
          qty: Number(r.cantidad || 1)
        }))
      )
    }
  }

  // Asegurar borrador activo en BD antes de descontar el primer producto en tiempo real
  const ensureDraftVenta = async (): Promise<string | null> => {
    if (draftVentaId) return draftVentaId
    if (!tallerId || !userId) return null

    const { data, error } = await supabase
      .from('ventas_directas')
      .insert({
        taller_id: tallerId,
        creado_por: userId,
        cliente_nombre: 'En atención',
        identificacion: 'S/N',
        total: 0,
        metodo_pago: 'efectivo',
        is_active: false,
        estado: 'en_curso'
      })
      .select('id')
      .single()

    if (error || !data) {
      Swal.fire('Error', error?.message || 'No se pudo abrir el ticket en curso.', 'error')
      return null
    }

    setDraftVentaId(data.id)
    return data.id
  }

  // =========================================================================
  // AGREGAR AL CARRITO -> DESCUENTA STOCK EN BD EN TIEMPO REAL
  // =========================================================================
  const addToCart = async (invId: string) => {
    if (busyItemId || procesando) return
    const invObj = inventario.find(x => x.id === invId)
    if (!invObj || Number(invObj.cantidad_stock) <= 0) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'warning',
        title: 'Producto sin stock disponible',
        showConfirmButton: false,
        timer: 1800
      })
      return
    }

    setBusyItemId(invId)
    try {
      const activeVentaId = await ensureDraftVenta()
      if (!activeVentaId) return

      const existing = cart.find(c => c.inventarioId === invId)
      if (existing) {
        const { error } = await supabase
          .from('ventas_items')
          .update({
            cantidad: existing.qty + 1,
            subtotal: (existing.qty + 1) * existing.precio_venta
          })
          .eq('id', existing.ventaItemId)

        if (error) throw error
      } else {
        const { error } = await supabase.from('ventas_items').insert({
          venta_id: activeVentaId,
          inventario_id: invObj.id,
          descripcion: invObj.nombre_pieza,
          cantidad: 1,
          precio_unitario: Number(invObj.precio_venta),
          costo_unitario: Number(invObj.precio_compra || 0),
          subtotal: Number(invObj.precio_venta)
        })

        if (error) throw error
      }

      await Promise.all([reloadCartFromDB(activeVentaId), loadInventarioOnly(tallerId)])
    } catch (err: any) {
      Swal.fire('Stock insuficiente', err.message || 'No se pudo reservar la unidad.', 'warning')
      await loadInventarioOnly(tallerId)
    } finally {
      setBusyItemId(null)
    }
  }

  // =========================================================================
  // QUITAR 1 UNIDAD O ELIMINAR ÍTEM -> DEVUELVE STOCK A BD EN TIEMPO REAL
  // =========================================================================
  const removeQty = async (cItem: CartItemPOS, removeAll = false) => {
    if (busyItemId || procesando || !draftVentaId) return
    setBusyItemId(cItem.inventarioId)

    try {
      if (!removeAll && cItem.qty > 1) {
        const { error } = await supabase
          .from('ventas_items')
          .update({
            cantidad: cItem.qty - 1,
            subtotal: (cItem.qty - 1) * cItem.precio_venta
          })
          .eq('id', cItem.ventaItemId)

        if (error) throw error
        await Promise.all([reloadCartFromDB(draftVentaId), loadInventarioOnly(tallerId)])
      } else {
        const { error } = await supabase.from('ventas_items').delete().eq('id', cItem.ventaItemId)
        if (error) throw error

        const remaining = cart.filter(x => x.ventaItemId !== cItem.ventaItemId)
        if (remaining.length === 0) {
          await supabase.from('ventas_directas').delete().eq('id', draftVentaId)
          setDraftVentaId(null)
          setCart([])
        } else {
          await reloadCartFromDB(draftVentaId)
        }
        await loadInventarioOnly(tallerId)
      }
    } catch (err: any) {
      Swal.fire('Error', err.message || 'No se pudo restituir la unidad.', 'error')
    } finally {
      setBusyItemId(null)
    }
  }

  // Vaciar todo el carrito devolviendo todas las unidades al stock en tiempo real
  const handleVaciarCarrito = async () => {
    if (!draftVentaId || cart.length === 0 || procesando) return
    setProcesando(true)
    try {
      await supabase.from('ventas_items').delete().eq('venta_id', draftVentaId)
      await supabase.from('ventas_directas').delete().eq('id', draftVentaId)
      setDraftVentaId(null)
      setCart([])
      await loadInventarioOnly(tallerId)
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: 'Carrito vaciado. Todas las unidades volvieron al stock.',
        showConfirmButton: false,
        timer: 2000
      })
    } finally {
      setProcesando(false)
    }
  }

  // =========================================================================
  // COBRAR NOTA DE VENTA (CONSOLIDA LA VENTA SIN DOBLE DESCUENTO)
  // =========================================================================
  const handleCobrar = async () => {
    setTouched({ cliente: true, metodoPago: true })
    if (cart.length === 0 || !draftVentaId) {
      return Swal.fire('Carrito Vacío', 'Agrega productos primero.', 'info')
    }
    if (!canCheckout) return

    setProcesando(true)
    const { error: closeErr } = await supabase
      .from('ventas_directas')
      .update({
        cliente_nombre: cliente.trim(),
        identificacion: 'S/N',
        total: totalCart,
        metodo_pago: metodoPago,
        is_active: true,
        estado: 'completada',
        created_at: new Date().toISOString()
      })
      .eq('id', draftVentaId)

    setProcesando(false)

    if (closeErr) {
      Swal.fire('Error al registrar cobro', closeErr.message, 'error')
      return
    }

    Swal.fire('¡Venta Registrada!', 'La Nota de Venta fue emitida y sumada al balance del taller.', 'success').then(
      () => {
        setDraftVentaId(null)
        setCart([])
        setCliente('')
        setMetodoPago('')
        setTouched({ cliente: false, metodoPago: false })
        loadInventarioOnly(tallerId)
      }
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full h-full flex flex-col">
      <div className="mb-6 flex flex-col md:flex-row items-start md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-primary">point_of_sale</span>
            Caja POS (Tiempo Real)
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            Cada producto añadido se descuenta al instante de Bóveda; si lo quitas del ticket, retorna automáticamente al stock.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 w-full md:w-auto">
          {(rol === 'admin' || rol === 'jefe') && tallerId && (
            <button
              type="button"
              onClick={() => setShowQrConfig(prev => !prev)}
              className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-black flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-base">qr_code_2</span>
              {tallerQrUrl ? 'Ver / Cambiar QR del Taller' : 'Subir QR de Pagos'}
            </button>
          )}

          {rol === 'admin' && (
            <div className="w-full md:w-64">
              <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                Franquicia que vende
              </label>
              <select
                value={tallerId}
                onChange={e => setTallerId(e.target.value)}
                className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant/20 rounded-lg text-sm text-primary font-black shadow-sm"
              >
                {talleres.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {showQrConfig && tallerId && (
        <div className="mb-6 max-w-md ml-auto">
          <QrPagoBox
            tallerId={tallerId}
            tallerNombre={tallerNombreActual}
            qrUrl={tallerQrUrl}
            canEditQr={rol === 'admin' || rol === 'jefe'}
            onQrUpdated={url => setTallerQrUrl(url)}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 flex-1">
        {/* Lado Izquierdo: Catálogo con Stock en Tiempo Real */}
        <div className="lg:col-span-8 flex flex-col bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm overflow-hidden p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-4 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-outline">search</span>
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
              placeholder="Busca repuesto o lubricante por nombre..."
              className="w-full bg-transparent border-none focus:ring-0 outline-none text-base sm:text-xl font-bold placeholder:text-outline-variant"
            />
          </div>

          {loading ? (
            <div className="text-center py-20">
              <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4 overflow-y-auto max-h-[55vh] lg:max-h-[62vh] pr-1 sm:pr-2 custom-scrollbar">
              {inventarioFiltrado.map(inv => {
                const inCart = cart.find(c => c.inventarioId === inv.id)
                const isBusy = busyItemId === inv.id
                const sinStock = Number(inv.cantidad_stock) <= 0
                return (
                  <button
                    key={inv.id}
                    disabled={sinStock || Boolean(busyItemId)}
                    onClick={() => addToCart(inv.id)}
                    className={`relative bg-surface-container hover:bg-surface-container-high transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-45 disabled:hover:scale-100 rounded-xl p-4 text-left border flex flex-col justify-between min-h-[130px] sm:aspect-square ${
                      inCart ? 'border-primary ring-2 ring-primary/20' : 'border-outline-variant/20'
                    }`}
                  >
                    {inCart && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-black font-mono">
                        En ticket: {inCart.qty}
                      </span>
                    )}

                    <h3 className="font-bold text-sm leading-tight text-on-surface line-clamp-3 pr-10">
                      {inv.nombre_pieza}
                    </h3>

                    <div className="mt-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider mb-1 ${
                          sinStock
                            ? 'bg-red-100 text-red-700'
                            : Number(inv.cantidad_stock) <= 5
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isBusy ? 'Sincronizando...' : `Stock libre: ${inv.cantidad_stock}`}
                      </span>
                      <span className="block text-xl font-mono font-black text-emerald-700">
                        Bs. {Number(inv.precio_venta).toFixed(2)}
                      </span>
                    </div>
                  </button>
                )
              })}
              {inventarioFiltrado.length === 0 && (
                <p className="col-span-full text-center text-outline font-bold py-10">
                  No hay mercadería coincidente en la bóveda de esta sede.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Lado Derecho: Ticket Actual en Tiempo Real y Cierre */}
        <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm flex flex-col max-h-none lg:max-h-[82vh]">
          <div className="p-4 bg-surface-container-high rounded-t-2xl border-b border-outline-variant/10 flex items-center justify-between">
            <h2 className="font-black text-lg text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">shopping_cart</span>
              Ticket en Curso
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleVaciarCarrito}
                disabled={procesando || Boolean(busyItemId)}
                className="text-[11px] font-black text-error hover:underline flex items-center gap-1 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[14px]">remove_shopping_cart</span>
                Vaciar y devolver
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
            {cart.length === 0 ? (
              <p className="text-center text-sm text-outline-variant font-bold max-w-[230px] mx-auto mt-12">
                1. Selecciona productos del catálogo para reservar su stock en tiempo real y habilitar el cobro.
              </p>
            ) : (
              cart.map(c => {
                const invMatch = inventario.find(x => x.id === c.inventarioId)
                const stockRestante = Number(invMatch?.cantidad_stock || 0)
                const isBusy = busyItemId === c.inventarioId
                return (
                  <div
                    key={c.ventaItemId}
                    className="flex flex-wrap sm:flex-nowrap justify-between items-center bg-surface-container p-3 rounded-xl border border-outline-variant/10 gap-2"
                  >
                    <div className="flex-1 min-w-[140px]">
                      <p className="text-xs font-black text-on-surface leading-tight truncate">
                        {c.nombre_pieza}
                      </p>
                      <p className="text-[10px] font-mono text-outline font-bold">
                        Bs. {c.precio_venta.toFixed(2)} c/u
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || procesando}
                        onClick={() => removeQty(c, false)}
                        className="w-6 h-6 rounded bg-surface-container-highest text-on-surface-variant hover:text-error flex items-center justify-center font-bold font-mono disabled:opacity-40"
                        title="Devolver 1 unidad al stock"
                      >
                        -
                      </button>
                      <span className="font-black text-sm font-mono w-5 text-center">{c.qty}</span>
                      <button
                        type="button"
                        disabled={isBusy || procesando || stockRestante <= 0}
                        onClick={() => addToCart(c.inventarioId)}
                        className="w-6 h-6 rounded bg-primary text-on-primary flex items-center justify-center font-bold font-mono disabled:opacity-40"
                        title="Agregar 1 unidad del stock"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || procesando}
                        onClick={() => removeQty(c, true)}
                        className="text-outline hover:text-error ml-0.5 disabled:opacity-40"
                        title="Quitar ítem y devolver todas sus unidades al stock"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    </div>

                    <div className="w-20 text-right font-mono font-black text-emerald-700 text-xs">
                      Bs. {(c.precio_venta * c.qty).toFixed(2)}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="p-5 bg-surface-container border-t border-outline-variant/10 rounded-b-2xl space-y-3">
            <div className="space-y-3 pb-3 border-b border-outline-variant/10">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                  Comprador (Solo Letras) *
                </label>
                <input
                  required
                  type="text"
                  disabled={clienteLocked}
                  value={cliente}
                  onChange={e => {
                    setCliente(sanitizePersonName(e.target.value))
                    setTouched(prev => ({ ...prev, cliente: true }))
                  }}
                  placeholder="Ej: María López"
                  className={getFieldClass(
                    'w-full text-xs font-bold bg-surface-container-low rounded-md p-2.5 outline-none transition-all',
                    {
                      locked: clienteLocked,
                      touched: touched.cliente,
                      hasValue: cliente.length > 0,
                      valid: clienteCheck.valid
                    }
                  )}
                />
                <FieldFeedback
                  locked={clienteLocked}
                  lockedBy="Productos en el carrito"
                  touched={touched.cliente}
                  hasValue={cliente.length > 0}
                  valid={clienteCheck.valid}
                  error={clienteCheck.error}
                  validText="Comprador válido"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                  Método de Pago *
                </label>
                <select
                  disabled={pagoLocked}
                  value={metodoPago}
                  onChange={e => {
                    setMetodoPago(e.target.value)
                    setTouched(prev => ({ ...prev, metodoPago: true }))
                  }}
                  className={getFieldClass(
                    'w-full text-xs font-bold bg-surface-container-low rounded-md p-2.5 outline-none transition-all',
                    {
                      locked: pagoLocked,
                      touched: touched.metodoPago,
                      hasValue: metodoPago.length > 0,
                      valid: pagoCheck.valid
                    }
                  )}
                >
                  <option value="">-- Seleccionar método de pago --</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="qr">Transferencia QR</option>
                </select>
                <FieldFeedback
                  locked={pagoLocked}
                  lockedBy="Comprador"
                  touched={touched.metodoPago}
                  hasValue={metodoPago.length > 0}
                  valid={pagoCheck.valid}
                  error={pagoCheck.error}
                  validText="Método seleccionado"
                />

                {metodoPago === 'qr' && !pagoLocked && tallerId && (
                  <div className="mt-2.5">
                    <QrPagoBox
                      tallerId={tallerId}
                      tallerNombre={tallerNombreActual}
                      qrUrl={tallerQrUrl}
                      montoCobrar={totalCart}
                      canEditQr={rol === 'admin' || rol === 'jefe'}
                      onQrUpdated={url => setTallerQrUrl(url)}
                    />
                  </div>
                )}
              </div>
            </div>

            {(rol === 'admin' || rol === 'jefe') && cart.length > 0 && (
              <div className="flex justify-between items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                <span>Ganancia estimada en esta venta:</span>
                <span className="font-mono font-black">+Bs. {gananciaCart.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between items-end">
              <span className="text-xs uppercase font-black tracking-widest text-on-surface-variant">
                Total Nota de Venta
              </span>
              <span className="text-2xl font-mono font-black text-primary">
                Bs. {totalCart.toFixed(2)}
              </span>
            </div>

            <button
              onClick={handleCobrar}
              disabled={!canCheckout}
              className="w-full py-3.5 bg-primary text-on-primary rounded-xl font-black text-base active:scale-95 transition-transform flex justify-center gap-2 items-center disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-1 shadow-xl shadow-primary/20"
            >
              {procesando ? (
                <span className="material-symbols-outlined animate-spin shadow-none">sync</span>
              ) : (
                <span className="material-symbols-outlined shadow-none">done_all</span>
              )}
              {procesando ? 'PROCESANDO...' : 'COBRAR NOTA DE VENTA'}
            </button>
          </div>
        </div>
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 20px; }
      `
        }}
      />
    </div>
  )
}

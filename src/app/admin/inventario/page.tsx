'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidDecimalKeys,
  blockInvalidIntegerKeys,
  sanitizeDecimal,
  sanitizeGeneralText,
  sanitizeInteger,
  validateCurrency,
  validatePositiveInt,
  validateRequiredText,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export default function InventarioPage() {
  const [piezas, setPiezas] = useState<any[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // Formulario de Nuevo Objeto en Bóveda
  const [form, setForm] = useState({
    nombre_pieza: '',
    cantidad_stock: '',
    precio_compra: '',
    precio_venta: ''
  })
  const [touched, setTouched] = useState({
    nombre_pieza: false,
    cantidad_stock: false,
    precio_compra: false,
    precio_venta: false
  })

  // Modal de Reabastecimiento (+ Incrementar Stock de Repuesto Existente)
  const [restockTarget, setRestockTarget] = useState<any | null>(null)
  const [restockForm, setRestockForm] = useState({
    cantidad_adicional: '',
    precio_compra: '',
    precio_venta: ''
  })
  const [restockTouched, setRestockTouched] = useState({
    cantidad_adicional: false,
    precio_compra: false,
    precio_venta: false
  })
  const [savingRestock, setSavingRestock] = useState(false)

  // Modal de Edición de Precios / Nombre
  const [editTarget, setEditTarget] = useState<any | null>(null)
  const [editForm, setEditForm] = useState({
    nombre_pieza: '',
    precio_compra: '',
    precio_venta: ''
  })
  const [editTouched, setEditTouched] = useState({
    nombre_pieza: false,
    precio_compra: false,
    precio_venta: false
  })
  const [savingEdit, setSavingEdit] = useState(false)

  const canManageInventory = rol === 'admin' || rol === 'jefe'

  useEffect(() => {
    fetchInit()
  }, [])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p) {
      setRol(p.rol)
      let initialTallerId = ''
      if (p.rol === 'admin') {
        const { data: t } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
        if (t) setTalleres(t)
        if (t && t.length > 0) {
          setTallerId(t[0].id)
          initialTallerId = t[0].id
        }
      } else if (p.taller_id) {
        setTallerId(p.taller_id)
        initialTallerId = p.taller_id
      }

      if (initialTallerId) {
        await fetchInventario(initialTallerId)
      } else {
        setLoading(false)
      }
    } else {
      setLoading(false)
    }
  }

  const fetchInventario = async (targetTaller: string) => {
    if (!targetTaller) return
    const { data } = await supabase
      .from('inventario')
      .select('*, talleres(nombre)')
      .eq('taller_id', targetTaller)
      .order('nombre_pieza', { ascending: true })
    if (data) setPiezas(data)
    setLoading(false)
  }

  // Recargar y suscribirse en tiempo real a cambios de stock (desde POS u Órdenes)
  useEffect(() => {
    if (!tallerId) return
    fetchInventario(tallerId)

    const channel = supabase
      .channel(`boveda_inv_${tallerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventario', filter: `taller_id=eq.${tallerId}` },
        () => {
          fetchInventario(tallerId)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [tallerId])

  // Detectar si el nombre ingresado ya existe en esta sede para sugerir sumar stock en lugar de duplicar
  const piezaDuplicada = form.nombre_pieza.trim().length >= 3
    ? piezas.find(p => p.nombre_pieza?.trim().toLowerCase() === form.nombre_pieza.trim().toLowerCase())
    : null

  // =========================================================
  // VALIDACIÓN SECUENCIAL: NUEVO OBJETO EN BÓVEDA
  // =========================================================
  const tallerCheck = validateSelect(tallerId, 'un taller destino')
  const nombreLocked = !tallerCheck.valid
  const nombreBaseCheck = validateRequiredText(form.nombre_pieza, 'El nombre del repuesto', 3, true)
  const nombreCheck = piezaDuplicada
    ? { valid: false, error: `Ya existe "${piezaDuplicada.nombre_pieza}" en bóveda. Usa "+ Sumar Stock" para incrementar su cantidad.` }
    : nombreBaseCheck

  const stockLocked = nombreLocked || !nombreCheck.valid
  const stockCheck = validatePositiveInt(form.cantidad_stock, 'Las unidades iniciales', 1, 999999)

  const compraLocked = stockLocked || !stockCheck.valid
  const compraCheck = validateCurrency(form.precio_compra, 'El precio de compra', false)

  const ventaLocked = compraLocked || !compraCheck.valid
  const ventaCheck = validateCurrency(form.precio_venta, 'El precio de venta al cliente', false)

  const compraNum = parseFloat(form.precio_compra || '0')
  const ventaNum = parseFloat(form.precio_venta || '0')
  const gananciaUnitariaForm = ventaCheck.valid && compraCheck.valid ? ventaNum - compraNum : null

  const canSubmit =
    canManageInventory &&
    tallerCheck.valid &&
    nombreCheck.valid &&
    stockCheck.valid &&
    compraCheck.valid &&
    ventaCheck.valid &&
    !submitting

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({
      nombre_pieza: true,
      cantidad_stock: true,
      precio_compra: true,
      precio_venta: true
    })
    if (!tallerId) return Swal.fire('Error', 'No hay sede seleccionada o asignada.', 'error')
    if (!canSubmit) return

    setSubmitting(true)
    const { error } = await supabase.from('inventario').insert({
      taller_id: tallerId,
      nombre_pieza: form.nombre_pieza.trim(),
      cantidad_stock: parseInt(form.cantidad_stock, 10),
      precio_compra: parseFloat(form.precio_compra),
      precio_venta: parseFloat(form.precio_venta)
    })

    if (error) {
      Swal.fire('Rechazado', error.message, 'error')
    } else {
      setForm({ nombre_pieza: '', cantidad_stock: '', precio_compra: '', precio_venta: '' })
      setTouched({ nombre_pieza: false, cantidad_stock: false, precio_compra: false, precio_venta: false })
      await fetchInventario(tallerId)
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Repuesto registrado con costo y precio de venta.',
        showConfirmButton: false,
        timer: 2200
      })
    }
    setSubmitting(false)
  }

  // =========================================================
  // REABASTECER / INCREMENTAR CANTIDAD DE REPUESTO EXISTENTE
  // =========================================================
  const openRestockModal = (pieza: any) => {
    setRestockTarget(pieza)
    setRestockForm({
      cantidad_adicional: '',
      precio_compra: Number(pieza.precio_compra || 0) > 0 ? String(pieza.precio_compra) : '',
      precio_venta: String(pieza.precio_venta || '')
    })
    setRestockTouched({
      cantidad_adicional: false,
      precio_compra: false,
      precio_venta: false
    })
  }

  const restockQtyCheck = validatePositiveInt(restockForm.cantidad_adicional, 'La cantidad a sumar', 1, 999999)
  const restockCompraLocked = !restockQtyCheck.valid
  const restockCompraCheck = validateCurrency(restockForm.precio_compra, 'El precio de compra', false)
  const restockVentaLocked = restockCompraLocked || !restockCompraCheck.valid
  const restockVentaCheck = validateCurrency(restockForm.precio_venta, 'El precio de venta', false)

  const canSaveRestock =
    Boolean(restockTarget) &&
    restockQtyCheck.valid &&
    restockCompraCheck.valid &&
    restockVentaCheck.valid &&
    !savingRestock

  const handleConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault()
    setRestockTouched({
      cantidad_adicional: true,
      precio_compra: true,
      precio_venta: true
    })
    if (!restockTarget || !canSaveRestock) return

    setSavingRestock(true)
    const addQty = parseInt(restockForm.cantidad_adicional, 10)
    const { data, error } = await supabase.rpc('reabastecer_inventario', {
      p_inventario_id: restockTarget.id,
      p_cantidad_adicional: addQty,
      p_precio_compra: parseFloat(restockForm.precio_compra),
      p_precio_venta: parseFloat(restockForm.precio_venta)
    })
    setSavingRestock(false)

    if (error) {
      Swal.fire('Error al incrementar stock', error.message, 'error')
      return
    }

    const res: any = data
    setRestockTarget(null)
    await fetchInventario(tallerId)
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: `Stock actualizado: ${res?.stock_anterior ?? ''} → ${res?.stock_nuevo ?? ''} uds.`,
      showConfirmButton: false,
      timer: 2400
    })
  }

  // =========================================================
  // EDITAR NOMBRE / PRECIO COMPRA / PRECIO VENTA
  // =========================================================
  const openEditModal = (pieza: any) => {
    setEditTarget(pieza)
    setEditForm({
      nombre_pieza: pieza.nombre_pieza || '',
      precio_compra: Number(pieza.precio_compra || 0) > 0 ? String(pieza.precio_compra) : '',
      precio_venta: String(pieza.precio_venta || '')
    })
    setEditTouched({
      nombre_pieza: false,
      precio_compra: false,
      precio_venta: false
    })
  }

  const editNombreCheck = validateRequiredText(editForm.nombre_pieza, 'El nombre del repuesto', 3, true)
  const editCompraLocked = !editNombreCheck.valid
  const editCompraCheck = validateCurrency(editForm.precio_compra, 'El precio de compra', false)
  const editVentaLocked = editCompraLocked || !editCompraCheck.valid
  const editVentaCheck = validateCurrency(editForm.precio_venta, 'El precio de venta', false)

  const canSaveEdit =
    Boolean(editTarget) &&
    editNombreCheck.valid &&
    editCompraCheck.valid &&
    editVentaCheck.valid &&
    !savingEdit

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setEditTouched({ nombre_pieza: true, precio_compra: true, precio_venta: true })
    if (!editTarget || !canSaveEdit) return

    setSavingEdit(true)
    const { error } = await supabase
      .from('inventario')
      .update({
        nombre_pieza: editForm.nombre_pieza.trim(),
        precio_compra: parseFloat(editForm.precio_compra),
        precio_venta: parseFloat(editForm.precio_venta)
      })
      .eq('id', editTarget.id)
    setSavingEdit(false)

    if (error) {
      Swal.fire('Error', error.message, 'error')
      return
    }

    setEditTarget(null)
    await fetchInventario(tallerId)
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: 'Precios actualizados correctamente.',
      showConfirmButton: false,
      timer: 2000
    })
  }

  const handleDelete = async (id: string) => {
    Swal.fire({
      title: '¿Eliminar autoparte del inventario visual?',
      text: 'Esta acción no afectará el historial de ventas u órdenes pasadas.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(async result => {
      if (result.isConfirmed) {
        const { error } = await supabase.from('inventario').delete().eq('id', id)
        if (error) {
          Swal.fire('No permitido', error.message, 'error')
          return
        }
        await fetchInventario(tallerId)
        Swal.fire('Eliminado', 'La pieza ha sido removida del stock disponible.', 'success')
      }
    })
  }

  // Métricas de Bóveda
  const piezasFiltradas = piezas.filter(p =>
    !busqueda.trim() || p.nombre_pieza?.toLowerCase().includes(busqueda.trim().toLowerCase())
  )
  const totalUnidades = piezas.reduce((acc, p) => acc + Number(p.cantidad_stock || 0), 0)
  const capitalInvertido = piezas.reduce(
    (acc, p) => acc + Number(p.cantidad_stock || 0) * Number(p.precio_compra || 0),
    0
  )
  const gananciaPotencial = piezas.reduce(
    (acc, p) =>
      acc + Number(p.cantidad_stock || 0) * (Number(p.precio_venta || 0) - Number(p.precio_compra || 0)),
    0
  )
  const alertasCriticas = piezas.filter(p => Number(p.cantidad_stock || 0) <= 5).length

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-blue-600">inventory_2</span>
            Bóveda de Inventario
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            Control en tiempo real de existencias, costo de compra, precio de venta al cliente y reabastecimiento directo.
          </p>
        </div>

        {rol === 'admin' && (
          <div className="w-full md:w-72">
            <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">
              Sucursal en Consulta
            </label>
            <select
              value={tallerId}
              onChange={e => {
                setLoading(true)
                setTallerId(e.target.value)
              }}
              className="w-full px-3.5 py-2.5 bg-surface-container-lowest border border-outline-variant/20 rounded-xl text-sm text-blue-800 font-black outline-none shadow-sm"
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

      {/* KPIs de Bóveda */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-blue-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Unidades Físicas</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-on-surface mt-2">{totalUnidades}</p>
          <p className="text-xs text-on-surface-variant mt-1">{piezas.length} ítems registrados en catálogo</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-slate-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Capital en Stock (Compra)</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-on-surface mt-2">Bs. {capitalInvertido.toFixed(2)}</p>
          <p className="text-xs text-on-surface-variant mt-1">Valorizado a costo de proveedor</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-emerald-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Margen Potencial en Stock</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-emerald-700 mt-2">+Bs. {gananciaPotencial.toFixed(2)}</p>
          <p className="text-xs text-emerald-700 font-semibold mt-1">Diferencia Venta vs Compra</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-amber-500 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Stock Bajo (&le; 5 uds)</p>
          <p className={`text-2xl sm:text-3xl font-black font-mono mt-2 ${alertasCriticas > 0 ? 'text-error' : 'text-emerald-700'}`}>
            {alertasCriticas}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            {alertasCriticas > 0 ? 'Requieren reabastecimiento' : 'Niveles saludables'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8">
        {/* Formulario Lateral: Nuevo Objeto */}
        {canManageInventory && (
          <div className="xl:col-span-4">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm space-y-4 xl:sticky xl:top-24"
            >
              <h2 className="font-black text-lg text-on-surface pb-2 border-b border-outline-variant/10 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">add_box</span>
                Nuevo Objeto en Bóveda
              </h2>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">
                  1. Nombre del Repuesto / Insumo *
                </label>
                <input
                  required
                  type="text"
                  disabled={nombreLocked}
                  value={form.nombre_pieza}
                  onChange={e => {
                    setForm({ ...form, nombre_pieza: sanitizeGeneralText(e.target.value) })
                    setTouched(prev => ({ ...prev, nombre_pieza: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold text-on-surface outline-none transition-all',
                    {
                      locked: nombreLocked,
                      touched: touched.nombre_pieza,
                      hasValue: form.nombre_pieza.length > 0,
                      valid: nombreCheck.valid
                    }
                  )}
                  placeholder="Ej: Bujía Bosch Iridium"
                />
                <FieldFeedback
                  locked={nombreLocked}
                  lockedBy="Sucursal"
                  touched={touched.nombre_pieza || Boolean(piezaDuplicada)}
                  hasValue={form.nombre_pieza.length > 0}
                  valid={nombreCheck.valid}
                  error={nombreCheck.error}
                  validText="Nombre disponible para registro"
                />

                {piezaDuplicada && (
                  <button
                    type="button"
                    onClick={() => openRestockModal(piezaDuplicada)}
                    className="mt-2 w-full py-2 px-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-black flex items-center justify-center gap-1.5 hover:bg-blue-100 transition-colors"
                  >
                    <span className="material-symbols-outlined text-sm">add_circle</span>
                    Sumar unidades a «{piezaDuplicada.nombre_pieza}» ({piezaDuplicada.cantidad_stock} actuales)
                  </button>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">
                  2. Cantidad Inicial (Unidades) *
                </label>
                <input
                  required
                  min="1"
                  step="1"
                  type="number"
                  inputMode="numeric"
                  disabled={stockLocked}
                  onKeyDown={blockInvalidIntegerKeys}
                  value={form.cantidad_stock}
                  onChange={e => {
                    setForm({ ...form, cantidad_stock: sanitizeInteger(e.target.value, 6) })
                    setTouched(prev => ({ ...prev, cantidad_stock: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-lg font-mono font-black outline-none transition-all',
                    {
                      locked: stockLocked,
                      touched: touched.cantidad_stock,
                      hasValue: form.cantidad_stock.length > 0,
                      valid: stockCheck.valid
                    }
                  )}
                  placeholder="Ej: 24"
                />
                <FieldFeedback
                  locked={stockLocked}
                  lockedBy="Nombre del Repuesto"
                  touched={touched.cantidad_stock}
                  hasValue={form.cantidad_stock.length > 0}
                  valid={stockCheck.valid}
                  error={stockCheck.error}
                  validText="Cantidad inicial válida"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">
                    3. Precio Compra (Bs.) *
                  </label>
                  <input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    inputMode="decimal"
                    disabled={compraLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={form.precio_compra}
                    onChange={e => {
                      setForm({ ...form, precio_compra: sanitizeDecimal(e.target.value) })
                      setTouched(prev => ({ ...prev, precio_compra: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-base font-mono text-slate-800 font-black outline-none transition-all',
                      {
                        locked: compraLocked,
                        touched: touched.precio_compra,
                        hasValue: form.precio_compra.length > 0,
                        valid: compraCheck.valid
                      }
                    )}
                    placeholder="Ej: 15.00"
                  />
                  <FieldFeedback
                    locked={compraLocked}
                    lockedBy="Cantidad Inicial"
                    touched={touched.precio_compra}
                    hasValue={form.precio_compra.length > 0}
                    valid={compraCheck.valid}
                    error={compraCheck.error}
                    validText="Costo válido"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">
                    4. Precio Venta (Bs.) *
                  </label>
                  <input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    inputMode="decimal"
                    disabled={ventaLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={form.precio_venta}
                    onChange={e => {
                      setForm({ ...form, precio_venta: sanitizeDecimal(e.target.value) })
                      setTouched(prev => ({ ...prev, precio_venta: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-base font-mono text-emerald-700 font-black outline-none transition-all',
                      {
                        locked: ventaLocked,
                        touched: touched.precio_venta,
                        hasValue: form.precio_venta.length > 0,
                        valid: ventaCheck.valid
                      }
                    )}
                    placeholder="Ej: 25.00"
                  />
                  <FieldFeedback
                    locked={ventaLocked}
                    lockedBy="Precio Compra"
                    touched={touched.precio_venta}
                    hasValue={form.precio_venta.length > 0}
                    valid={ventaCheck.valid}
                    error={ventaCheck.error}
                    validText="P.V.P. válido"
                  />
                </div>
              </div>

              {gananciaUnitariaForm !== null && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                    gananciaUnitariaForm >= 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  <span>{gananciaUnitariaForm >= 0 ? 'Ganancia neta por unidad:' : 'Atención (venta bajo costo):'}</span>
                  <span className="font-mono font-black text-sm">
                    {gananciaUnitariaForm >= 0 ? '+' : ''}Bs. {gananciaUnitariaForm.toFixed(2)}
                  </span>
                </div>
              )}

              <button
                disabled={!canSubmit}
                type="submit"
                className="w-full py-3 bg-primary text-on-primary font-black tracking-tight rounded-xl active:scale-95 transition-all flex items-center justify-center gap-2 hover:bg-on-primary-fixed-variant mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-sm">inventory</span>
                {submitting ? 'Guardando...' : 'Registrar en Bóveda'}
              </button>
            </form>
          </div>
        )}

        {/* Tabla Central de Bóveda */}
        <div className={`${canManageInventory ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-4`}>
          <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm flex items-center gap-3">
            <span className="material-symbols-outlined text-outline">search</span>
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
              placeholder="Buscar repuesto o insumo en la bóveda..."
              className="w-full bg-transparent outline-none text-sm font-bold text-on-surface placeholder:text-outline"
            />
          </div>

          {loading ? (
            <div className="text-center p-12">
              <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
            </div>
          ) : (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-surface-container-high border-b border-outline-variant/10">
                  <tr>
                    <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                      Repuesto / Objeto
                    </th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-center">
                      Stock Actual
                    </th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                      Compra
                    </th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                      Venta Cliente
                    </th>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                      Ganancia / Ud.
                    </th>
                    {canManageInventory && (
                      <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                        Acciones de Stock
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/10">
                  {piezasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-sm font-medium text-outline">
                        No hay repuestos registrados que coincidan con la búsqueda.
                      </td>
                    </tr>
                  ) : (
                    piezasFiltradas.map(p => {
                      const compra = Number(p.precio_compra || 0)
                      const venta = Number(p.precio_venta || 0)
                      const margen = venta - compra
                      return (
                        <tr key={p.id} className="hover:bg-surface-container-low transition-colors">
                          <td className="px-5 py-4">
                            <span className="text-sm font-black text-on-surface block">{p.nombre_pieza}</span>
                            <span className="text-[10px] text-outline font-mono uppercase">
                              ID: {p.id.split('-')[0]}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center px-3 py-1 rounded-full font-mono text-xs font-black ${
                                Number(p.cantidad_stock) <= 0
                                  ? 'bg-red-100 text-red-700 border border-red-200'
                                  : Number(p.cantidad_stock) <= 5
                                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                    : 'bg-surface-container-highest text-on-surface'
                              }`}
                            >
                              {p.cantidad_stock} uds
                            </span>
                          </td>

                          <td className="px-4 py-4 text-slate-700 font-bold font-mono text-sm text-right whitespace-nowrap">
                            Bs. {compra.toFixed(2)}
                          </td>

                          <td className="px-4 py-4 text-blue-800 font-black font-mono text-sm text-right whitespace-nowrap">
                            Bs. {venta.toFixed(2)}
                          </td>

                          <td className="px-4 py-4 font-mono text-sm font-black text-right whitespace-nowrap">
                            <span className={margen >= 0 ? 'text-emerald-700' : 'text-error'}>
                              {margen >= 0 ? '+' : ''}Bs. {margen.toFixed(2)}
                            </span>
                          </td>

                          {canManageInventory && (
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => openRestockModal(p)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                                  title="Incrementar unidades a este repuesto existente"
                                >
                                  <span className="material-symbols-outlined text-[15px]">add_circle</span>
                                  Sumar Stock
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  className="p-1.5 rounded-lg bg-surface-container-high hover:bg-slate-200 text-slate-700 transition-colors"
                                  title="Editar nombre o precios de compra/venta"
                                >
                                  <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>

                                {rol === 'admin' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(p.id)}
                                    className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-error transition-colors"
                                    title="Eliminar ítem del catálogo"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: INCREMENTAR STOCK EXISTENTE (+ SUMAR UNIDADES) */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                  Reabastecimiento de Bóveda
                </p>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">{restockTarget.nombre_pieza}</h3>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600">Existencia actual: <strong className="font-mono text-slate-900">{restockTarget.cantidad_stock} uds</strong></span>
              {restockQtyCheck.valid && (
                <span className="text-emerald-700 font-mono font-black text-sm">
                  Nuevo total: {Number(restockTarget.cantidad_stock) + parseInt(restockForm.cantidad_adicional, 10)} uds
                </span>
              )}
            </div>

            <form onSubmit={handleConfirmRestock} noValidate className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                  1. Unidades Nuevas a Sumar *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  autoFocus
                  onKeyDown={blockInvalidIntegerKeys}
                  value={restockForm.cantidad_adicional}
                  onChange={e => {
                    setRestockForm({ ...restockForm, cantidad_adicional: sanitizeInteger(e.target.value, 6) })
                    setRestockTouched(prev => ({ ...prev, cantidad_adicional: true }))
                  }}
                  placeholder="Ej: 12"
                  className={getFieldClass(
                    'w-full px-3.5 py-2.5 bg-slate-100 rounded-lg text-lg font-mono font-black outline-none transition-all',
                    {
                      touched: restockTouched.cantidad_adicional,
                      hasValue: restockForm.cantidad_adicional.length > 0,
                      valid: restockQtyCheck.valid
                    }
                  )}
                />
                <FieldFeedback
                  touched={restockTouched.cantidad_adicional}
                  hasValue={restockForm.cantidad_adicional.length > 0}
                  valid={restockQtyCheck.valid}
                  error={restockQtyCheck.error}
                  validText="Cantidad a incrementar válida"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                    2. Precio Compra (Bs.) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    disabled={restockCompraLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={restockForm.precio_compra}
                    onChange={e => {
                      setRestockForm({ ...restockForm, precio_compra: sanitizeDecimal(e.target.value) })
                      setRestockTouched(prev => ({ ...prev, precio_compra: true }))
                    }}
                    placeholder="Ej: 15.00"
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-slate-100 rounded-lg font-mono font-black outline-none transition-all',
                      {
                        locked: restockCompraLocked,
                        touched: restockTouched.precio_compra,
                        hasValue: restockForm.precio_compra.length > 0,
                        valid: restockCompraCheck.valid
                      }
                    )}
                  />
                  <FieldFeedback
                    locked={restockCompraLocked}
                    lockedBy="Unidades a Sumar"
                    touched={restockTouched.precio_compra}
                    hasValue={restockForm.precio_compra.length > 0}
                    valid={restockCompraCheck.valid}
                    error={restockCompraCheck.error}
                    validText="Costo confirmado"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                    3. Precio Venta (Bs.) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    disabled={restockVentaLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={restockForm.precio_venta}
                    onChange={e => {
                      setRestockForm({ ...restockForm, precio_venta: sanitizeDecimal(e.target.value) })
                      setRestockTouched(prev => ({ ...prev, precio_venta: true }))
                    }}
                    placeholder="Ej: 25.00"
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-slate-100 rounded-lg font-mono font-black text-emerald-700 outline-none transition-all',
                      {
                        locked: restockVentaLocked,
                        touched: restockTouched.precio_venta,
                        hasValue: restockForm.precio_venta.length > 0,
                        valid: restockVentaCheck.valid
                      }
                    )}
                  />
                  <FieldFeedback
                    locked={restockVentaLocked}
                    lockedBy="Precio Compra"
                    touched={restockTouched.precio_venta}
                    hasValue={restockForm.precio_venta.length > 0}
                    valid={restockVentaCheck.valid}
                    error={restockVentaCheck.error}
                    validText="Venta confirmada"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!canSaveRestock}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-sm">add_task</span>
                  {savingRestock ? 'Sumando...' : 'Incrementar Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR PRECIOS Y NOMBRE */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-700">
                  Actualizar Datos de Catálogo
                </p>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">{editTarget.nombre_pieza}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmEdit} noValidate className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                  1. Nombre del Repuesto *
                </label>
                <input
                  type="text"
                  value={editForm.nombre_pieza}
                  onChange={e => {
                    setEditForm({ ...editForm, nombre_pieza: sanitizeGeneralText(e.target.value) })
                    setEditTouched(prev => ({ ...prev, nombre_pieza: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3.5 py-2.5 bg-slate-100 rounded-lg text-sm font-bold outline-none transition-all',
                    {
                      touched: editTouched.nombre_pieza,
                      hasValue: editForm.nombre_pieza.length > 0,
                      valid: editNombreCheck.valid
                    }
                  )}
                />
                <FieldFeedback
                  touched={editTouched.nombre_pieza}
                  hasValue={editForm.nombre_pieza.length > 0}
                  valid={editNombreCheck.valid}
                  error={editNombreCheck.error}
                  validText="Nombre válido"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                    2. Precio Compra (Bs.) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    disabled={editCompraLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={editForm.precio_compra}
                    onChange={e => {
                      setEditForm({ ...editForm, precio_compra: sanitizeDecimal(e.target.value) })
                      setEditTouched(prev => ({ ...prev, precio_compra: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-slate-100 rounded-lg font-mono font-black outline-none transition-all',
                      {
                        locked: editCompraLocked,
                        touched: editTouched.precio_compra,
                        hasValue: editForm.precio_compra.length > 0,
                        valid: editCompraCheck.valid
                      }
                    )}
                  />
                  <FieldFeedback
                    locked={editCompraLocked}
                    lockedBy="Nombre"
                    touched={editTouched.precio_compra}
                    hasValue={editForm.precio_compra.length > 0}
                    valid={editCompraCheck.valid}
                    error={editCompraCheck.error}
                    validText="Costo válido"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-1 block">
                    3. Precio Venta (Bs.) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    disabled={editVentaLocked}
                    onKeyDown={blockInvalidDecimalKeys}
                    value={editForm.precio_venta}
                    onChange={e => {
                      setEditForm({ ...editForm, precio_venta: sanitizeDecimal(e.target.value) })
                      setEditTouched(prev => ({ ...prev, precio_venta: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-slate-100 rounded-lg font-mono font-black text-emerald-700 outline-none transition-all',
                      {
                        locked: editVentaLocked,
                        touched: editTouched.precio_venta,
                        hasValue: editForm.precio_venta.length > 0,
                        valid: editVentaCheck.valid
                      }
                    )}
                  />
                  <FieldFeedback
                    locked={editVentaLocked}
                    lockedBy="Precio Compra"
                    touched={editTouched.precio_venta}
                    hasValue={editForm.precio_venta.length > 0}
                    valid={editVentaCheck.valid}
                    error={editVentaCheck.error}
                    validText="Precio venta válido"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!canSaveEdit}
                  className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-sm">save</span>
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidDecimalKeys,
  sanitizeDecimal,
  sanitizeGeneralText,
  validateCurrency,
  validateRequiredText,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export interface TarifarioServicio {
  id: string
  taller_id: string
  categoria: string
  nombre_servicio: string
  precio: number
  cobra_por_punto: boolean
  puntos_sugeridos: string[]
  activo: boolean
}

const CATEGORIAS_TARIFARIO = [
  'Mantenimientos (Paquetes)',
  'Motor',
  'Sistemas de: Frenos, Suspensión y Dirección',
  'Sistema de Tracción',
  'Sistema Eléctrico',
  'Diagnóstico y Otros'
]

const PUNTOS_ELECTRICOS_PRESET = [
  'Faro delantero (alta/baja)',
  'Luz trasera / freno',
  'Guiñadores / intermitentes',
  'Arranque eléctrico / relé',
  'Sistema de carga / estator',
  'Tablero / bocina'
]

const PUNTOS_FUGAS_PRESET = [
  'Tapa de balancines / culata',
  'Empaque cilindro / base',
  'Retén de piñón / eje cambios',
  'Tapón de cárter / filtro',
  'Tapa de embrague / volante'
]

const PLANTILLA_TERRA_MOTORS = [
  { categoria: 'Mantenimientos (Paquetes)', nombre_servicio: 'Afinado de motor (carburación/inyección, aceite, filtros, bujía y balancines)', precio: 200, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Mantenimientos (Paquetes)', nombre_servicio: 'Mantenimiento básico (cambio de aceite, mant. transmisión y frenos)', precio: 200, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Mantenimientos (Paquetes)', nombre_servicio: 'Mantenimiento medio (afinado de motor + mant. básico)', precio: 400, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Mantenimientos (Paquetes)', nombre_servicio: 'Mantenimiento completo (mant. medio + tren delantero/trasero, suspensión y dirección)', precio: 600, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Limpieza de carburador', precio: 120, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Limpieza de inyectores y cuerpo de aceleración', precio: 150, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Cambio de aceite de motor', precio: 40, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Calibración de balancines', precio: 120, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Cambio de embrague', precio: 150, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Trabajo de culata', precio: 350, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Reparación de motor (medio paquete)', precio: 600, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Reparación de motor (motor completo)', precio: 1000, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Motor', nombre_servicio: 'Reparación de fugas de aceite de motor (por punto)', precio: 50, cobra_por_punto: true, puntos_sugeridos: PUNTOS_FUGAS_PRESET },
  { categoria: 'Sistemas de: Frenos, Suspensión y Dirección', nombre_servicio: 'Mantenimiento de pastillas de freno delantero', precio: 40, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistemas de: Frenos, Suspensión y Dirección', nombre_servicio: 'Mantenimiento de pastillas de freno trasero', precio: 40, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistemas de: Frenos, Suspensión y Dirección', nombre_servicio: 'Mantenimiento de líquido de freno', precio: 60, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistemas de: Frenos, Suspensión y Dirección', nombre_servicio: 'Mantenimiento de telescopios', precio: 300, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistemas de: Frenos, Suspensión y Dirección', nombre_servicio: 'Mantenimiento de monoshock', precio: 150, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistema de Tracción', nombre_servicio: 'Mantenimiento del kit de arrastre', precio: 70, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistema de Tracción', nombre_servicio: 'Cambio del kit de arrastre', precio: 120, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistema Eléctrico', nombre_servicio: 'Sistema eléctrico básico por punto', precio: 50, cobra_por_punto: true, puntos_sugeridos: PUNTOS_ELECTRICOS_PRESET },
  { categoria: 'Sistema Eléctrico', nombre_servicio: 'Sistema eléctrico complejo por punto', precio: 100, cobra_por_punto: true, puntos_sugeridos: PUNTOS_ELECTRICOS_PRESET },
  { categoria: 'Sistema Eléctrico', nombre_servicio: 'Revisión general del sistema eléctrico', precio: 200, cobra_por_punto: false, puntos_sugeridos: [] },
  { categoria: 'Sistema Eléctrico', nombre_servicio: 'Cambio del ramal eléctrico', precio: 200, cobra_por_punto: false, puntos_sugeridos: [] }
]

export default function TarifarioServiciosPage() {
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])
  const [servicios, setServicios] = useState<TarifarioServicio[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busquedaTarifa, setBusquedaTarifa] = useState('')

  const canEditTarifario = rol === 'admin' || rol === 'jefe'

  const [form, setForm] = useState({
    categoria: '',
    nombre_servicio: '',
    cobra_por_punto: false,
    precio: '',
    puntos_sugeridos: [] as string[]
  })
  const [nuevoPunto, setNuevoPunto] = useState('')
  const [touched, setTouched] = useState({
    categoria: false,
    nombre_servicio: false,
    precio: false
  })

  // Validaciones secuenciales en tiempo real
  const tallerCheck = validateSelect(tallerId, 'una sucursal')
  const catLocked = !tallerCheck.valid
  const catCheck = validateSelect(form.categoria, 'una categoría del tarifario')

  const nombreLocked = catLocked || !catCheck.valid
  const nombreCheck = validateRequiredText(form.nombre_servicio, 'El nombre del servicio', 3, true)

  const precioLocked = nombreLocked || !nombreCheck.valid
  const precioCheck = validateCurrency(
    form.precio,
    form.cobra_por_punto ? 'El precio por punto' : 'El precio del servicio',
    false
  )

  const canSubmit = tallerCheck.valid && catCheck.valid && nombreCheck.valid && precioCheck.valid && !saving

  useEffect(() => {
    fetchInit()
  }, [])

  useEffect(() => {
    if (tallerId) {
      fetchTarifario(tallerId)
    }
  }, [tallerId])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }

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
    } else {
      setLoading(false)
    }
  }

  const fetchTarifario = async (targetTaller: string) => {
    setLoading(true)
    const { data } = await supabase
      .from('tarifario_servicios')
      .select('*')
      .eq('taller_id', targetTaller)
      .order('categoria', { ascending: true })
      .order('nombre_servicio', { ascending: true })

    if (data) {
      setServicios(
        data.map((s: any) => ({
          ...s,
          puntos_sugeridos: Array.isArray(s.puntos_sugeridos) ? s.puntos_sugeridos : []
        }))
      )
    }
    setLoading(false)
  }

  const resetForm = () => {
    setEditingId(null)
    setForm({
      categoria: '',
      nombre_servicio: '',
      cobra_por_punto: false,
      precio: '',
      puntos_sugeridos: []
    })
    setNuevoPunto('')
    setTouched({ categoria: false, nombre_servicio: false, precio: false })
  }

  const handleAddPunto = () => {
    const clean = sanitizeGeneralText(nuevoPunto, 60).trim()
    if (clean.length < 2) return
    if (!form.puntos_sugeridos.includes(clean)) {
      setForm(prev => ({ ...prev, puntos_sugeridos: [...prev.puntos_sugeridos, clean] }))
    }
    setNuevoPunto('')
  }

  const handleRemovePunto = (pt: string) => {
    setForm(prev => ({
      ...prev,
      puntos_sugeridos: prev.puntos_sugeridos.filter(x => x !== pt)
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ categoria: true, nombre_servicio: true, precio: true })
    if (!canSubmit || !tallerId) return

    setSaving(true)
    const payload = {
      taller_id: tallerId,
      categoria: form.categoria,
      nombre_servicio: form.nombre_servicio.trim(),
      precio: parseFloat(form.precio),
      cobra_por_punto: form.cobra_por_punto,
      puntos_sugeridos: form.cobra_por_punto ? form.puntos_sugeridos : [],
      activo: true
    }

    let error = null
    if (editingId) {
      const res = await supabase.from('tarifario_servicios').update(payload).eq('id', editingId)
      error = res.error
    } else {
      const res = await supabase.from('tarifario_servicios').insert(payload)
      error = res.error
    }

    setSaving(false)

    if (error) {
      Swal.fire('Error', error.message, 'error')
    } else {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: editingId ? 'Servicio actualizado en el tarifario.' : 'Servicio añadido al tarifario.',
        showConfirmButton: false,
        timer: 2000
      })
      resetForm()
      fetchTarifario(tallerId)
    }
  }

  const handleEdit = (srv: TarifarioServicio) => {
    setEditingId(srv.id)
    setForm({
      categoria: srv.categoria,
      nombre_servicio: srv.nombre_servicio,
      cobra_por_punto: srv.cobra_por_punto,
      precio: String(srv.precio),
      puntos_sugeridos: srv.puntos_sugeridos || []
    })
    setTouched({ categoria: true, nombre_servicio: true, precio: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (id: string) => {
    const confirm = await Swal.fire({
      title: '¿Eliminar servicio del tarifario?',
      text: 'Las órdenes pasadas conservarán su historial de cobro.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ba1a1a',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    })
    if (!confirm.isConfirmed) return

    await supabase.from('tarifario_servicios').delete().eq('id', id)
    fetchTarifario(tallerId)
  }

  const handleCargarPlantilla = async () => {
    if (!tallerId) return
    const confirm = await Swal.fire({
      title: '¿Cargar Tarifario Base Oficial?',
      text: 'Se añadirán servicios estándar de Mantenimiento, Motor, Frenos, Tracción y Sistema Eléctrico (incluyendo servicios por punto) que podrás editar libremente.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, cargar plantilla',
      cancelButtonText: 'Cancelar'
    })
    if (!confirm.isConfirmed) return

    setSaving(true)
    const rows = PLANTILLA_TERRA_MOTORS.map(item => ({
      ...item,
      taller_id: tallerId,
      activo: true
    }))
    const { error } = await supabase.from('tarifario_servicios').insert(rows)
    setSaving(false)

    if (error) {
      Swal.fire('Error', error.message, 'error')
    } else {
      fetchTarifario(tallerId)
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Tarifario oficial cargado con éxito.',
        showConfirmButton: false,
        timer: 2200
      })
    }
  }

  const serviciosFiltrados = servicios.filter(s => {
    const term = busquedaTarifa.trim().toLowerCase()
    if (!term) return true
    return (
      s.nombre_servicio.toLowerCase().includes(term) ||
      s.categoria.toLowerCase().includes(term) ||
      s.puntos_sugeridos.some(pt => pt.toLowerCase().includes(term))
    )
  })

  // Agrupar servicios por categoría
  const categoriasConServicios = Array.from(new Set(serviciosFiltrados.map(s => s.categoria)))

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest mb-2">
            <span className="material-symbols-outlined text-xs">
              {canEditTarifario ? 'price_check' : 'visibility'}
            </span>
            {canEditTarifario
              ? 'Catálogo Estandarizado de Mano de Obra'
              : 'Modo Consulta para Atención al Cliente (Solo Lectura)'}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-primary">fact_check</span>
            Tarifario Oficial de Servicios
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            {canEditTarifario
              ? 'Define los precios fijos o por puntos revisados que se marcarán con check en las órdenes de reparación.'
              : 'Consulta los precios oficiales de mano de obra y servicios por punto de tu sucursal para informar a los clientes.'}
          </p>
        </div>

        {canEditTarifario && (
          <div className="flex flex-wrap items-end gap-3 w-full md:w-auto">
            {rol === 'admin' && talleres.length > 0 && (
              <div className="w-full sm:w-auto">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                  Taller / Sucursal
                </label>
                <select
                  value={tallerId}
                  onChange={e => setTallerId(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm font-bold text-primary outline-none"
                >
                  {talleres.map(t => (
                    <option key={t.id} value={t.id}>{t.nombre}</option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              disabled={saving || !tallerId}
              onClick={handleCargarPlantilla}
              className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-secondary-container text-on-secondary-container hover:bg-secondary hover:text-on-secondary text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">auto_awesome</span>
              Cargar Tarifario Base
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Formulario Lateral (Exclusivo Administrador y Jefe de Taller) */}
        {canEditTarifario && (
        <div className="xl:col-span-4">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/15 shadow-sm space-y-4 xl:sticky xl:top-24"
          >
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/10">
              <h2 className="font-black text-lg text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">
                  {editingId ? 'edit_note' : 'add_task'}
                </span>
                {editingId ? 'Editar Servicio' : 'Nuevo Servicio'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-bold text-outline hover:text-error"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                1. Categoría del Sistema *
              </label>
              <select
                disabled={catLocked}
                value={form.categoria}
                onChange={e => {
                  setForm({ ...form, categoria: e.target.value })
                  setTouched(prev => ({ ...prev, categoria: true }))
                }}
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                  { locked: catLocked, touched: touched.categoria, hasValue: form.categoria.length > 0, valid: catCheck.valid }
                )}
              >
                <option value="">-- Seleccionar categoría --</option>
                {CATEGORIAS_TARIFARIO.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <FieldFeedback
                locked={catLocked}
                lockedBy="Sucursal"
                touched={touched.categoria}
                hasValue={form.categoria.length > 0}
                valid={catCheck.valid}
                error={catCheck.error}
                validText="Categoría seleccionada"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                2. Descripción del Servicio *
              </label>
              <input
                type="text"
                required
                disabled={nombreLocked}
                placeholder="Ej: Sistema eléctrico básico por punto"
                value={form.nombre_servicio}
                onChange={e => {
                  setForm({ ...form, nombre_servicio: sanitizeGeneralText(e.target.value, 140) })
                  setTouched(prev => ({ ...prev, nombre_servicio: true }))
                }}
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                  { locked: nombreLocked, touched: touched.nombre_servicio, hasValue: form.nombre_servicio.length > 0, valid: nombreCheck.valid }
                )}
              />
              <FieldFeedback
                locked={nombreLocked}
                lockedBy="Categoría del Sistema"
                touched={touched.nombre_servicio}
                hasValue={form.nombre_servicio.length > 0}
                valid={nombreCheck.valid}
                error={nombreCheck.error}
                validText="Servicio válido"
              />
            </div>

            {/* Modalidad: Tarifa Fija vs Cobro por Puntos */}
            <div className={precioLocked ? 'opacity-55 pointer-events-none' : ''}>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">
                3. Modalidad de Cobro *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={precioLocked}
                  onClick={() => setForm(prev => ({ ...prev, cobra_por_punto: false }))}
                  className={`p-2.5 rounded-xl border text-xs font-black transition-all flex flex-col items-center gap-1 ${
                    !form.cobra_por_punto
                      ? 'bg-primary text-on-primary border-primary shadow-sm'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">check_box</span>
                  Tarifa Fija
                </button>
                <button
                  type="button"
                  disabled={precioLocked}
                  onClick={() => setForm(prev => ({ ...prev, cobra_por_punto: true }))}
                  className={`p-2.5 rounded-xl border text-xs font-black transition-all flex flex-col items-center gap-1 ${
                    form.cobra_por_punto
                      ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">checklist</span>
                  Por Varios Puntos
                </button>
              </div>
              {form.cobra_por_punto && (
                <p className="text-[11px] text-blue-800 bg-blue-50 p-2.5 rounded-lg border border-blue-200 mt-2 font-semibold">
                  En la orden se podrá marcar cada punto revisado y el sistema multiplicará automáticamente el precio por la cantidad de puntos marcados.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                4. {form.cobra_por_punto ? 'Precio por Cada Punto (Bs.)' : 'Precio de Mano de Obra (Bs.)'} *
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                disabled={precioLocked}
                onKeyDown={blockInvalidDecimalKeys}
                placeholder={form.cobra_por_punto ? 'Ej: 50.00' : 'Ej: 200.00'}
                value={form.precio}
                onChange={e => {
                  setForm({ ...form, precio: sanitizeDecimal(e.target.value) })
                  setTouched(prev => ({ ...prev, precio: true }))
                }}
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-lg font-mono font-black text-emerald-700 outline-none transition-all',
                  { locked: precioLocked, touched: touched.precio, hasValue: form.precio.length > 0, valid: precioCheck.valid }
                )}
              />
              <FieldFeedback
                locked={precioLocked}
                lockedBy="Descripción del Servicio"
                touched={touched.precio}
                hasValue={form.precio.length > 0}
                valid={precioCheck.valid}
                error={precioCheck.error}
                validText={form.cobra_por_punto ? 'Tarifa por punto válida' : 'Tarifa fija válida'}
              />
            </div>

            {/* Puntos sugeridos cuando cobra_por_punto = true */}
            {form.cobra_por_punto && !precioLocked && (
              <div className="p-3.5 rounded-xl bg-surface-container border border-outline-variant/25 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface">
                    Puntos Revisables (Opcional)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        puntos_sugeridos: PUNTOS_ELECTRICOS_PRESET
                      }))
                    }
                    className="text-[10px] font-black text-blue-700 hover:underline"
                  >
                    + Sugerir eléctricos
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nuevoPunto}
                    onChange={e => setNuevoPunto(sanitizeGeneralText(e.target.value, 60))}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddPunto()
                      }
                    }}
                    placeholder="Ej: Faro delantero, Arranque..."
                    className="flex-1 px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPunto}
                    className="px-3 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-black"
                  >
                    Añadir
                  </button>
                </div>

                {form.puntos_sugeridos.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {form.puntos_sugeridos.map(pt => (
                      <span
                        key={pt}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-blue-200 text-[11px] font-bold text-slate-800"
                      >
                        {pt}
                        <button
                          type="button"
                          onClick={() => handleRemovePunto(pt)}
                          className="text-slate-400 hover:text-error"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-on-surface-variant">
                    Si no defines nombres de puntos específicos, el mecánico podrá sumar puntos genéricos (Punto 1, Punto 2, etc.).
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full py-3.5 rounded-xl bg-primary text-on-primary font-black tracking-tight text-sm hover:bg-on-primary-fixed active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-primary/15"
            >
              <span className="material-symbols-outlined text-base">save</span>
              {saving ? 'Guardando...' : editingId ? 'Actualizar Servicio' : 'Guardar en Tarifario'}
            </button>
          </form>
        </div>
        )}

        {/* Vista Tipo Hoja Oficial de Tarifario */}
        <div className={`${canEditTarifario ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-6`}>
          {servicios.length > 0 && (
            <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/15 shadow-sm flex items-center gap-3">
              <span className="material-symbols-outlined text-outline">search</span>
              <input
                type="text"
                value={busquedaTarifa}
                onChange={e => setBusquedaTarifa(sanitizeGeneralText(e.target.value, 60))}
                placeholder="Buscar servicio, paquete o categoría para consultar precio..."
                className="w-full bg-transparent outline-none text-sm font-bold text-on-surface placeholder:text-outline"
              />
              {busquedaTarifa && (
                <button
                  type="button"
                  onClick={() => setBusquedaTarifa('')}
                  className="text-outline hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base">close</span>
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="p-16 flex justify-center">
              <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
            </div>
          ) : servicios.length === 0 ? (
            <div className="bg-surface-container-lowest p-12 rounded-2xl border border-dashed border-outline-variant/40 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-outline">receipt_long</span>
              <h3 className="text-xl font-black text-on-surface">Este taller aún no tiene servicios en su Tarifario</h3>
              <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                {canEditTarifario ? (
                  <>
                    Crea tus servicios de mano de obra en el panel izquierdo o usa el botón <b>&quot;Cargar Tarifario Base&quot;</b> arriba a la derecha para empezar con una plantilla completa.
                  </>
                ) : (
                  'Solicita al Jefe de Taller o al Administrador registrar el catálogo oficial de precios de mano de obra.'
                )}
              </p>
            </div>
          ) : categoriasConServicios.length === 0 ? (
            <div className="bg-surface-container-lowest p-10 rounded-2xl border border-outline-variant/20 text-center">
              <p className="text-sm font-bold text-outline">
                No se encontraron servicios que coincidan con «{busquedaTarifa}».
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {categoriasConServicios.map(cat => {
                const items = serviciosFiltrados.filter(s => s.categoria === cat)
                return (
                  <div
                    key={cat}
                    className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm overflow-hidden"
                  >
                    <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-widest flex items-center gap-2">
                        <span className="material-symbols-outlined text-sm text-orange-400">build_circle</span>
                        {cat}
                      </h3>
                      <span className="text-[10px] font-mono text-slate-300">{items.length} servicio(s)</span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-surface-container-high border-b border-outline-variant/15">
                          <tr>
                            <th className="px-4 sm:px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Servicio</th>
                            <th className="px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-on-surface-variant whitespace-nowrap">Cobro</th>
                            <th className="px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right whitespace-nowrap">Precio</th>
                            {canEditTarifario && (
                              <th className="px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right whitespace-nowrap">Acciones</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/10">
                          {items.map(srv => (
                            <tr key={srv.id} className="hover:bg-surface-container-low transition-colors">
                              <td className="px-4 sm:px-5 py-3.5 min-w-[200px]">
                                <p className="text-sm font-bold text-on-surface">{srv.nombre_servicio}</p>
                                {srv.cobra_por_punto && srv.puntos_sugeridos.length > 0 && (
                                  <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
                                    Puntos: {srv.puntos_sugeridos.join(' • ')}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                {srv.cobra_por_punto ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-200">
                                    <span className="material-symbols-outlined text-[12px]">checklist</span>
                                    Por Punto
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-700">
                                    Fijo
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono font-black text-sm sm:text-base text-emerald-700 whitespace-nowrap">
                                Bs. {Number(srv.precio).toFixed(2)}
                                {srv.cobra_por_punto && <span className="text-[10px] text-blue-700 font-bold"> /pto</span>}
                              </td>
                              {canEditTarifario && (
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleEdit(srv)}
                                    title="Editar servicio"
                                    className="p-1.5 text-outline hover:text-primary transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-base">edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(srv.id)}
                                    title="Eliminar servicio"
                                    className="p-1.5 text-outline hover:text-error transition-colors ml-1"
                                  >
                                    <span className="material-symbols-outlined text-base">delete</span>
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { sanitizeGeneralText } from '@/lib/validation'

interface VentaItemDetalle {
  id: string
  inventario_id: string | null
  descripcion: string
  cantidad: number
  precio_unitario: number
  costo_unitario: number
  subtotal: number
}

interface VentaRealizadaRow {
  id: string
  taller_id: string
  cliente_nombre: string
  identificacion: string
  total: number
  metodo_pago: string
  estado: string
  created_at: string
  talleres?: { nombre: string } | null
  ventas_items?: VentaItemDetalle[]
}

type FiltroPeriodo = 'hoy' | 'semana' | 'mes' | 'todo'

export default function VentasRealizadasPOSPage() {
  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<{ id: string; nombre: string }[]>([])
  const [filtroTaller, setFiltroTaller] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [filtroPago, setFiltroPago] = useState('todos')
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodo>('mes')

  const [ventas, setVentas] = useState<VentaRealizadaRow[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedNota, setSelectedNota] = useState<VentaRealizadaRow | null>(null)

  useEffect(() => {
    fetchInit()
  }, [])

  const fetchInit = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (!p) {
      setLoading(false)
      return
    }

    setRol(p.rol)
    let initialTaller = 'todos'
    if (p.rol === 'admin') {
      const { data: t } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
      if (t) setTalleres(t)
      initialTaller = 'todos'
      setFiltroTaller('todos')
    } else if (p.taller_id) {
      initialTaller = p.taller_id
      setFiltroTaller(p.taller_id)
    }

    await loadVentas(p.rol, initialTaller)
    setLoading(false)
  }

  const loadVentas = async (currentRol: string, targetTaller: string) => {
    const filterSingle = currentRol !== 'admin' || (targetTaller && targetTaller !== 'todos')

    let q = supabase
      .from('ventas_directas')
      .select(
        'id, taller_id, cliente_nombre, identificacion, total, metodo_pago, estado, created_at, talleres(nombre), ventas_items(id, inventario_id, descripcion, cantidad, precio_unitario, costo_unitario, subtotal)'
      )
      .eq('estado', 'completada')
      .order('created_at', { ascending: false })

    if (filterSingle && targetTaller && targetTaller !== 'todos') {
      q = q.eq('taller_id', targetTaller)
    }

    const { data } = await q
    if (data) setVentas(data as any)
  }

  useEffect(() => {
    if (!rol) return
    loadVentas(rol, filtroTaller)

    const channel = supabase
      .channel(`ventas_pos_hist_${filtroTaller}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas_directas' }, () => {
        loadVentas(rol, filtroTaller)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [rol, filtroTaller])

  // Filtrado en tiempo real por periodo, método de pago y búsqueda textual
  const ventasFiltradas = useMemo(() => {
    const now = new Date()
    const curY = now.getFullYear()
    const curM = now.getMonth()
    const curD = now.getDate()
    const sevenDaysAgo = new Date(curY, curM, curD - 6, 0, 0, 0).getTime()
    const term = busqueda.trim().toLowerCase()

    return ventas.filter(v => {
      const d = new Date(v.created_at)

      // 1. Periodo
      if (filtroPeriodo === 'hoy') {
        if (d.getFullYear() !== curY || d.getMonth() !== curM || d.getDate() !== curD) return false
      } else if (filtroPeriodo === 'semana') {
        if (d.getTime() < sevenDaysAgo) return false
      } else if (filtroPeriodo === 'mes') {
        if (d.getFullYear() !== curY || d.getMonth() !== curM) return false
      }

      // 2. Método de pago
      if (filtroPago !== 'todos' && (v.metodo_pago || '').toLowerCase() !== filtroPago) {
        return false
      }

      // 3. Texto (comprador, código corto o descripción de producto vendido)
      if (term) {
        const shortCode = v.id.split('-')[0].toLowerCase()
        const matchCliente = (v.cliente_nombre || '').toLowerCase().includes(term)
        const matchCode = shortCode.includes(term)
        const matchItems = (v.ventas_items || []).some(it =>
          (it.descripcion || '').toLowerCase().includes(term)
        )
        if (!matchCliente && !matchCode && !matchItems) return false
      }

      return true
    })
  }, [ventas, filtroPeriodo, filtroPago, busqueda])

  // Métricas del registro POS filtrado
  const metricas = useMemo(() => {
    let unidades = 0
    let facturacion = 0
    let costoTotal = 0

    for (const v of ventasFiltradas) {
      facturacion += Number(v.total || 0)
      for (const it of v.ventas_items || []) {
        const cant = Number(it.cantidad || 0)
        unidades += cant
        costoTotal += Number(it.costo_unitario || 0) * cant
      }
    }

    return {
      cantidadNotas: ventasFiltradas.length,
      unidades,
      facturacion,
      gananciaNeta: facturacion - costoTotal
    }
  }, [ventasFiltradas])

  const renderPagoBadge = (metodo: string) => {
    const m = (metodo || '').toLowerCase()
    if (m === 'qr') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-100 text-indigo-800 border border-indigo-200">
          <span className="material-symbols-outlined text-[13px]">qr_code_2</span>
          Transferencia QR
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
        <span className="material-symbols-outlined text-[13px]">payments</span>
        Efectivo
      </span>
    )
  }

  const formatFechaHora = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleString('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const esSoloConsultaMecanico = rol === 'mecanico'
  const puedeGestionarYVerMargen = rol === 'admin' || rol === 'jefe'

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          {esSoloConsultaMecanico && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-[10px] font-black uppercase tracking-widest mb-2">
              <span className="material-symbols-outlined text-xs">visibility</span>
              Solo Lectura — Verificación de Registro
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-primary">receipt_long</span>
            Ventas Realizadas (POS)
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            {esSoloConsultaMecanico
              ? 'Vista de consulta únicamente para verificar que las ventas realizadas en mostrador quedaron registradas.'
              : 'Registro exclusivo de Notas de Venta emitidas por ventanilla en la Caja POS.'}
          </p>
        </div>

        {puedeGestionarYVerMargen && (
          <Link
            href="/admin/ventas"
            className="w-full sm:w-auto justify-center px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm hover:opacity-95 self-start md:self-auto"
          >
            <span className="material-symbols-outlined text-base">point_of_sale</span>
            Ir a Caja (POS)
          </Link>
        )}
      </div>

      {/* KPIs Financieros de Ventas POS (Exclusivo Admin y Jefe de Taller) */}
      {puedeGestionarYVerMargen && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-slate-700 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            Notas de Venta POS
          </p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-on-surface mt-2">{metricas.cantidadNotas}</p>
          <p className="text-xs text-on-surface-variant mt-1">Transacciones cerradas en mostrador</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-indigo-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            Productos Despachados
          </p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-indigo-700 mt-2">{metricas.unidades}</p>
          <p className="text-xs text-on-surface-variant mt-1">Unidades totales vendidas</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-blue-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            Total Cobrado en POS
          </p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-blue-800 mt-2">
            Bs. {metricas.facturacion.toFixed(2)}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">Ingresos brutos de ventanilla</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-emerald-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
            Ganancia Neta POS
          </p>
          <p
            className={`text-2xl sm:text-3xl font-black font-mono mt-2 ${
              metricas.gananciaNeta >= 0 ? 'text-emerald-700' : 'text-error'
            }`}
          >
            {metricas.gananciaNeta >= 0 ? '+' : ''}Bs. {metricas.gananciaNeta.toFixed(2)}
          </p>
          <p className="text-xs text-emerald-700 font-semibold mt-1">Precio Venta − Costo Compra</p>
        </div>
      </div>
      )}

      {/* Barra de Filtros */}
      <div
        className={`bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm grid grid-cols-1 ${
          rol === 'admin' ? 'md:grid-cols-4' : 'md:grid-cols-3'
        } gap-3`}
      >
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
            search
          </span>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
            placeholder="Buscar comprador, producto o código..."
            className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-medium outline-none focus:border-primary"
          />
        </div>

        <select
          value={filtroPeriodo}
          onChange={e => setFiltroPeriodo(e.target.value as FiltroPeriodo)}
          className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
        >
          <option value="hoy">Periodo: Hoy</option>
          <option value="semana">Periodo: Últimos 7 días</option>
          <option value="mes">Periodo: Este Mes</option>
          <option value="todo">Periodo: Todo el Historial</option>
        </select>

        <select
          value={filtroPago}
          onChange={e => setFiltroPago(e.target.value)}
          className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
        >
          <option value="todos">Método de Pago: Todos</option>
          <option value="efectivo">Solo Efectivo</option>
          <option value="qr">Solo Transferencia QR</option>
        </select>

        {rol === 'admin' && (
          <select
            value={filtroTaller}
            onChange={e => setFiltroTaller(e.target.value)}
            className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-primary outline-none"
          >
            <option value="todos">Sucursal: Todas</option>
            {talleres.map(t => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tabla de Registro de Ventas POS */}
      {loading ? (
        <div className="text-center py-16">
          <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
        </div>
      ) : (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-surface-container-high border-b border-outline-variant/10">
              <tr>
                <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Nota / Fecha
                </th>
                <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Comprador {rol === 'admin' ? '/ Sede' : ''}
                </th>
                <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Productos Vendidos
                </th>
                <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-center">
                  Pago
                </th>
                <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                  Total Cobrado
                </th>
                {puedeGestionarYVerMargen ? (
                  <>
                    <th className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                      Ganancia
                    </th>
                    <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                      Recibo
                    </th>
                  </>
                ) : (
                  <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">
                    Estado
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {ventasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={puedeGestionarYVerMargen ? 7 : 6} className="p-12 text-center text-sm font-bold text-outline">
                    No existen ventas de mostrador POS registradas para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                ventasFiltradas.map(v => {
                  const items = Array.isArray(v.ventas_items) ? v.ventas_items : []
                  const costoVenta = items.reduce(
                    (acc, it) => acc + Number(it.costo_unitario || 0) * Number(it.cantidad || 0),
                    0
                  )
                  const ganancia = Number(v.total || 0) - costoVenta
                  return (
                    <tr key={v.id} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs font-black text-primary block">
                          #POS-{v.id.split('-')[0].toUpperCase()}
                        </span>
                        <span className="text-[11px] font-mono text-on-surface-variant">
                          {formatFechaHora(v.created_at)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-sm font-black text-on-surface block">
                          {v.cliente_nombre || 'Cliente de Mostrador'}
                        </span>
                        {rol === 'admin' && v.talleres?.nombre && (
                          <span className="text-[11px] font-bold text-slate-500">{v.talleres.nombre}</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {items.length === 0 ? (
                          <span className="text-xs text-outline italic">Sin detalle</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {items.map(it => (
                              <span
                                key={it.id}
                                className="px-2 py-0.5 rounded-md bg-surface-container-high text-xs font-bold text-on-surface"
                              >
                                <strong className="font-mono text-primary">{it.cantidad}x</strong> {it.descripcion}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4 text-center whitespace-nowrap">{renderPagoBadge(v.metodo_pago)}</td>

                      <td className="px-4 py-4 text-right font-mono font-black text-sm text-on-surface whitespace-nowrap">
                        Bs. {Number(v.total || 0).toFixed(2)}
                      </td>

                      {puedeGestionarYVerMargen ? (
                        <>
                          <td className="px-4 py-4 text-right font-mono font-black text-sm whitespace-nowrap">
                            <span className={ganancia >= 0 ? 'text-emerald-700' : 'text-error'}>
                              {ganancia >= 0 ? '+' : ''}Bs. {ganancia.toFixed(2)}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedNota(v)}
                              className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-xs font-black transition-colors inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[15px]">visibility</span>
                              Nota
                            </button>
                          </td>
                        </>
                      ) : (
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <span className="material-symbols-outlined text-[13px]">check_circle</span>
                            Registrada
                          </span>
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

      {/* MODAL DE COMPROBANTE / NOTA DE VENTA POS (Solo Admin y Jefe) */}
      {puedeGestionarYVerMargen && selectedNota && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between border-b border-dashed border-slate-300 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                  Nota de Venta — Mostrador POS
                </span>
                <h3 className="text-xl font-black text-slate-900 font-mono mt-0.5">
                  #POS-{selectedNota.id.split('-')[0].toUpperCase()}
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {formatFechaHora(selectedNota.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNota(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 font-bold">Comprador:</span>
                <span className="font-black text-slate-900">{selectedNota.cliente_nombre}</span>
              </div>
              {selectedNota.talleres?.nombre && (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-bold">Sucursal:</span>
                  <span className="font-bold text-slate-800">{selectedNota.talleres.nombre}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-bold">Método de Pago:</span>
                {renderPagoBadge(selectedNota.metodo_pago)}
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                Detalle de Productos
              </p>
              {(selectedNota.ventas_items || []).map(it => (
                <div
                  key={it.id}
                  className="flex items-center justify-between text-xs py-2 border-b border-slate-100"
                >
                  <div>
                    <p className="font-bold text-slate-900">{it.descripcion}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {it.cantidad} ud(s) × Bs. {Number(it.precio_unitario).toFixed(2)}
                    </p>
                  </div>
                  <span className="font-mono font-black text-slate-900">
                    Bs. {Number(it.subtotal).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t-2 border-slate-900 pt-3 flex items-center justify-between">
              <div>
                <span className="text-xs font-black uppercase tracking-widest text-slate-600 block">
                  Total Cancelado
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Comprobante interno de control (sin crédito fiscal)
                </span>
              </div>
              <span className="text-2xl font-mono font-black text-slate-900">
                Bs. {Number(selectedNota.total || 0).toFixed(2)}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">print</span>
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => setSelectedNota(null)}
                className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

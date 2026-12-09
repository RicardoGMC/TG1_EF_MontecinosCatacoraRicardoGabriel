'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { sanitizeGeneralText } from '@/lib/validation'

interface AuditLogRow {
  id: string
  accion: string
  tabla_afectada: string
  detalles: string
  created_at: string
  taller_id: string | null
  taller_nombre: string | null
  usuario_id: string | null
  usuario_email: string | null
  usuario_nombre: string | null
  usuario_rol: string | null
}

type CategoriaAuditoria = 'todos' | 'ventas' | 'vehiculos' | 'inventario_gastos' | 'seguridad'

const ACCIONES_VENTAS = new Set(['VENTA_MOSTRADOR', 'VENTA_POS'])
const ACCIONES_VEHICULOS = new Set([
  'RECEPCION_VEHICULO',
  'CREACION_ORDEN',
  'ATENCION_VEHICULO',
  'CAMBIO_ESTADO',
  'SERVICIO_VEHICULO',
  'REPUESTO_VEHICULO',
  'ENTREGA_VEHICULO',
  'CANCELACION_ORDEN'
])
const ACCIONES_INV_GASTOS = new Set([
  'REGISTRO_PIEZA',
  'REABASTECIMIENTO_STOCK',
  'MODIFICACION_STOCK',
  'EDICION_CATALOGO',
  'ELIMINACION_INVENTARIO',
  'REGISTRO_GASTO'
])

export default function AuditoriaLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [rol, setRol] = useState('')
  const [currentUserId, setCurrentUserId] = useState('')
  const [miTallerNombre, setMiTallerNombre] = useState('')

  // Filtros
  const [busqueda, setBusqueda] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState<CategoriaAuditoria>('todos')
  const [filtroTallerId, setFiltroTallerId] = useState('todos')
  const [filtroAlcanceJefe, setFiltroAlcanceJefe] = useState<'todo_taller' | 'mis_movimientos'>('todo_taller')

  useEffect(() => {
    fetchLogs()

    const channel = supabase
      .channel('auditoria_logs_live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'auditoria_logs' }, () => {
        fetchLogs(true)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchLogs = async (silent = false) => {
    if (!silent) setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setCurrentUserId(user.id)

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (!p) {
      setLoading(false)
      return
    }
    setRol(p.rol)

    if (p.rol === 'admin' || p.rol === 'jefe') {
      const { data, error } = await supabase.rpc('get_scoped_audit_logs')
      if (!error && data) {
        setLogs(data as AuditLogRow[])
      }

      if (p.rol === 'admin') {
        const { data: tList } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
        if (tList) setTalleres(tList)
      } else if (p.rol === 'jefe' && p.taller_id) {
        const { data: tSingle } = await supabase.from('talleres').select('nombre').eq('id', p.taller_id).single()
        if (tSingle) setMiTallerNombre(tSingle.nombre)
      }
    }

    setLoading(false)
  }

  if (loading) {
    return (
      <div className="p-8 text-center">
        <span className="material-symbols-outlined animate-spin text-4xl text-outline mt-10">sync</span>
      </div>
    )
  }

  if (rol !== 'admin' && rol !== 'jefe') {
    return (
      <div className="p-16 text-center max-w-2xl mx-auto mt-10 bg-error/10 text-error rounded-3xl border border-error/20">
        <span className="material-symbols-outlined text-5xl mb-4">gavel</span>
        <h2 className="text-2xl font-black uppercase tracking-widest">Acceso Denegado</h2>
        <p className="font-medium mt-2">Esta sección está restringida mediante RLS para Super Administradores y Jefes de Taller.</p>
      </div>
    )
  }

  const isSuperAdmin = rol === 'admin'

  const esVentaOVehiculo = (accion: string) =>
    ACCIONES_VENTAS.has(accion) || ACCIONES_VEHICULOS.has(accion)

  const getBadgeAccion = (accion: string) => {
    if (ACCIONES_VENTAS.has(accion)) {
      return {
        label: 'Venta en Caja POS',
        cls: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
        icon: 'point_of_sale'
      }
    }
    switch (accion) {
      case 'RECEPCION_VEHICULO':
      case 'CREACION_ORDEN':
        return {
          label: 'Recepción de Vehículo',
          cls: 'bg-blue-100 text-blue-800 border border-blue-300',
          icon: 'directions_car'
        }
      case 'SERVICIO_VEHICULO':
        return {
          label: 'Servicio Realizado',
          cls: 'bg-indigo-100 text-indigo-800 border border-indigo-300',
          icon: 'handyman'
        }
      case 'REPUESTO_VEHICULO':
        return {
          label: 'Repuesto Instalado',
          cls: 'bg-cyan-100 text-cyan-900 border border-cyan-300',
          icon: 'build_circle'
        }
      case 'ENTREGA_VEHICULO':
        return {
          label: 'Vehículo Entregado',
          cls: 'bg-emerald-600 text-white border border-emerald-700',
          icon: 'task_alt'
        }
      case 'CANCELACION_ORDEN':
        return {
          label: 'Orden Cancelada',
          cls: 'bg-red-100 text-red-800 border border-red-300',
          icon: 'cancel'
        }
      case 'ATENCION_VEHICULO':
      case 'CAMBIO_ESTADO':
        return {
          label: 'Atención de Vehículo',
          cls: 'bg-amber-100 text-amber-900 border border-amber-300',
          icon: 'car_repair'
        }
      case 'REABASTECIMIENTO_STOCK':
        return {
          label: 'Ingreso de Stock',
          cls: 'bg-teal-100 text-teal-900 border border-teal-300',
          icon: 'add_box'
        }
      case 'REGISTRO_PIEZA':
      case 'EDICION_CATALOGO':
      case 'MODIFICACION_STOCK':
        return {
          label: 'Bóveda de Inventario',
          cls: 'bg-slate-200 text-slate-800 border border-slate-300',
          icon: 'inventory_2'
        }
      case 'REGISTRO_GASTO':
        return {
          label: 'Egreso Operativo',
          cls: 'bg-rose-100 text-rose-800 border border-rose-300',
          icon: 'trending_down'
        }
      default:
        return {
          label: accion.replace(/_/g, ' '),
          cls: 'bg-secondary-container text-on-secondary-container border border-outline-variant/20',
          icon: 'policy'
        }
    }
  }

  const getRolNombre = (r: string | null) => {
    if (r === 'admin') return 'Administrador'
    if (r === 'jefe') return 'Jefe de Taller'
    if (r === 'mecanico') return 'Mecánico'
    return 'Operador'
  }

  const logsFiltrados = logs.filter(log => {
    const term = busqueda.trim().toLowerCase()
    const matchText =
      !term ||
      log.accion.toLowerCase().includes(term) ||
      log.detalles.toLowerCase().includes(term) ||
      log.tabla_afectada.toLowerCase().includes(term) ||
      (log.usuario_nombre || '').toLowerCase().includes(term) ||
      (log.usuario_email || '').toLowerCase().includes(term) ||
      (log.taller_nombre || '').toLowerCase().includes(term)

    const matchCategoria =
      filtroCategoria === 'todos' ||
      (filtroCategoria === 'ventas' && ACCIONES_VENTAS.has(log.accion)) ||
      (filtroCategoria === 'vehiculos' && ACCIONES_VEHICULOS.has(log.accion)) ||
      (filtroCategoria === 'inventario_gastos' && ACCIONES_INV_GASTOS.has(log.accion)) ||
      (filtroCategoria === 'seguridad' &&
        !ACCIONES_VENTAS.has(log.accion) &&
        !ACCIONES_VEHICULOS.has(log.accion) &&
        !ACCIONES_INV_GASTOS.has(log.accion))

    const matchTaller =
      !isSuperAdmin ||
      filtroTallerId === 'todos' ||
      (filtroTallerId === 'global' ? !log.taller_id : log.taller_id === filtroTallerId)

    const matchJefeScope =
      isSuperAdmin ||
      filtroAlcanceJefe === 'todo_taller' ||
      log.usuario_id === currentUserId

    return matchText && matchCategoria && matchTaller && matchJefeScope
  })

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600/10 text-blue-800 text-[10px] font-black uppercase tracking-widest mb-2">
            <span className="material-symbols-outlined text-xs">
              {isSuperAdmin ? 'public' : 'store'}
            </span>
            {isSuperAdmin
              ? 'Alcance Global • Todas las Sedes'
              : `Alcance Restringido • ${miTallerNombre || 'Mi Taller Asignado'}`}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-blue-600">policy</span>
            {isSuperAdmin ? 'Auditoría Central' : 'Auditoría de mi Taller'}
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            {isSuperAdmin
              ? 'Bitácora en vivo con identificación por nombre del personal que atiende vehículos, realiza ventas POS o modifica registros.'
              : 'Supervisión por nombre de quién recepcionó, reparó o entregó cada vehículo y quién realizó cada venta POS en tu taller.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLogs(false)}
          className="w-full md:w-auto justify-center px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-highest text-on-surface text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border border-outline-variant/30 transition-all active:scale-95"
        >
          <span className="material-symbols-outlined text-sm">refresh</span>
          Actualizar
        </button>
      </div>

      {/* Filtros de Auditoría */}
      <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="relative sm:col-span-2">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
            placeholder="Buscar por nombre de empleado, placa, cliente o producto..."
            className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-medium outline-none focus:border-primary"
          />
        </div>

        <select
          value={filtroCategoria}
          onChange={e => setFiltroCategoria(e.target.value as CategoriaAuditoria)}
          className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
        >
          <option value="todos">Operación: Todas</option>
          <option value="ventas">Ventas Realizadas (POS)</option>
          <option value="vehiculos">Atención de Vehículos</option>
          <option value="inventario_gastos">Inventario y Egresos</option>
          <option value="seguridad">Usuarios y Configuración</option>
        </select>

        {isSuperAdmin ? (
          <select
            value={filtroTallerId}
            onChange={e => setFiltroTallerId(e.target.value)}
            className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
          >
            <option value="todos">Sucursal: Todas</option>
            <option value="global">Eventos Globales</option>
            {talleres.map(t => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        ) : (
          <select
            value={filtroAlcanceJefe}
            onChange={e => setFiltroAlcanceJefe(e.target.value as any)}
            className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
          >
            <option value="todo_taller">Personal: Todo mi taller</option>
            <option value="mis_movimientos">Personal: Solo mis atenciones</option>
          </select>
        )}
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm overflow-hidden overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-surface-container-high border-b border-outline-variant/10">
            <tr>
              <th className="px-4 sm:px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Tipo de Evento</th>
              <th className="px-4 sm:px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Atendido por (Usuario / Sede)</th>
              <th className="px-4 sm:px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Detalle de Venta o Atención</th>
              <th className="px-4 sm:px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant hidden md:table-cell text-right">Fecha y Hora</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/10">
            {logsFiltrados.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-10 text-center text-sm font-bold text-outline">
                  No hay eventos registrados para este filtro.
                </td>
              </tr>
            ) : (
              logsFiltrados.map(log => {
                const badge = getBadgeAccion(log.accion)
                const esAtencionDirecta = esVentaOVehiculo(log.accion)
                const nombreResponsable =
                  log.usuario_nombre?.trim() ||
                  log.usuario_email?.split('@')[0] ||
                  'Sistema'

                return (
                  <tr key={log.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="px-4 sm:px-5 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wider uppercase ${badge.cls}`}>
                        <span className="material-symbols-outlined text-[13px]">{badge.icon}</span>
                        {badge.label}
                      </span>
                      <p className="text-[10px] text-outline mt-1.5 font-mono">ID: {log.id.split('-')[0]}</p>
                    </td>

                    <td className="px-4 sm:px-5 py-4 min-w-[210px]">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-black text-xs flex items-center justify-center uppercase shrink-0">
                          {nombreResponsable.slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {esAtencionDirecta && (
                              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Atendió
                              </span>
                            )}
                            <span className="text-sm font-black text-on-surface">
                              {nombreResponsable}
                            </span>
                            {log.usuario_id === currentUserId && (
                              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-black uppercase">
                                Tú
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-on-surface-variant font-semibold flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="font-bold text-slate-700">{getRolNombre(log.usuario_rol)}</span>
                            <span className="opacity-40">•</span>
                            <span className="inline-flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[12px] text-primary">store</span>
                              {log.taller_nombre || 'Alcance Global'}
                            </span>
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 sm:px-5 py-4 min-w-[220px]">
                      <p className="text-sm font-bold text-on-surface max-w-lg leading-snug">{log.detalles}</p>
                      <p className="text-[10px] text-outline mt-1 font-mono">Módulo: {log.tabla_afectada}</p>
                      <p className="text-[10px] text-on-surface-variant mt-1 font-mono md:hidden">
                        {new Date(log.created_at).toLocaleString('es-BO')}
                      </p>
                    </td>

                    <td className="px-4 sm:px-5 py-4 text-right hidden md:table-cell font-mono text-xs text-on-surface-variant whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('es-BO')}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

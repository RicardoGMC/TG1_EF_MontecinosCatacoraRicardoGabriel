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

export default function AuditoriaLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [rol, setRol] = useState('')
  const [currentUserId, setCurrentUserId] = useState('')
  const [miTallerNombre, setMiTallerNombre] = useState('')

  // Filtros
  const [busqueda, setBusqueda] = useState('')
  const [filtroTallerId, setFiltroTallerId] = useState('todos')
  const [filtroAlcanceJefe, setFiltroAlcanceJefe] = useState<'todo_taller' | 'mis_movimientos'>('todo_taller')

  useEffect(() => {
    fetchLogs()
  }, [])

  const fetchLogs = async () => {
    setLoading(true)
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

  const logsFiltrados = logs.filter(log => {
    const term = busqueda.trim().toLowerCase()
    const matchText =
      !term ||
      log.accion.toLowerCase().includes(term) ||
      log.detalles.toLowerCase().includes(term) ||
      log.tabla_afectada.toLowerCase().includes(term) ||
      (log.usuario_email || '').toLowerCase().includes(term) ||
      (log.usuario_nombre || '').toLowerCase().includes(term) ||
      (log.taller_nombre || '').toLowerCase().includes(term)

    const matchTaller =
      !isSuperAdmin ||
      filtroTallerId === 'todos' ||
      (filtroTallerId === 'global' ? !log.taller_id : log.taller_id === filtroTallerId)

    const matchJefeScope =
      isSuperAdmin ||
      filtroAlcanceJefe === 'todo_taller' ||
      log.usuario_id === currentUserId

    return matchText && matchTaller && matchJefeScope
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
              ? 'Registro inmutable de eventos ejecutados en toda la estructura de la franquicia.'
              : 'Registro inmutable exclusivamente de tus movimientos y de las operaciones que ocurren en tu taller asignado.'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          className="w-full md:w-auto justify-center px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-highest text-on-surface text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border border-outline-variant/30 transition-all active:scale-95"
        >
          <span className="material-symbols-outlined text-sm">refresh</span>
          Actualizar
        </button>
      </div>

      {/* Filtros de Auditoría */}
      <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative md:col-span-2">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
            placeholder="Buscar evento, placa, repuesto o usuario..."
            className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-medium outline-none focus:border-primary"
          />
        </div>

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
            <option value="todo_taller">Ver: Todo lo que pasa en mi taller</option>
            <option value="mis_movimientos">Ver: Solo mis propios movimientos</option>
          </select>
        )}
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm overflow-hidden overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-surface-container-high border-b border-outline-variant/10">
            <tr>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Evento</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Taller / Autor</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Detalle de Operación</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant hidden md:table-cell text-right">Fecha y Hora</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/10">
            {logsFiltrados.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-10 text-center text-sm font-bold text-outline">
                  No hay eventos registrados para este filtro en tu taller.
                </td>
              </tr>
            ) : (
              logsFiltrados.map(log => (
                <tr key={log.id} className="hover:bg-surface-container-low transition-colors">
                  <td className="px-5 py-4">
                    <span className="px-2.5 py-1 rounded-md bg-secondary-container text-on-secondary-container text-[9px] font-black tracking-widest uppercase">
                      {log.accion}
                    </span>
                    <p className="text-[10px] text-outline mt-2 font-mono">ID: {log.id.split('-')[0]}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-bold text-on-surface flex items-center gap-1">
                      <span className="material-symbols-outlined text-xs text-primary">store</span>
                      {log.taller_nombre || 'Alcance Global'}
                    </p>
                    <p className="text-xs text-on-surface-variant font-semibold flex items-center gap-1 mt-1">
                      <span className="material-symbols-outlined text-xs">person</span>
                      {log.usuario_nombre || log.usuario_email || (log.usuario_id ? `${log.usuario_id.split('-')[0]}***` : 'Sistema')}
                      {log.usuario_id === currentUserId && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-black uppercase">
                          Tú
                        </span>
                      )}
                    </p>
                  </td>
                  <td className="px-4 sm:px-5 py-4 min-w-[200px]">
                    <p className="text-sm font-bold text-on-surface max-w-md">{log.detalles}</p>
                    <p className="text-[10px] text-outline mt-1 font-mono">Módulo: {log.tabla_afectada}</p>
                    <p className="text-[10px] text-on-surface-variant mt-1 font-mono md:hidden">
                      {new Date(log.created_at).toLocaleString('es-ES')}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-right hidden md:table-cell font-mono text-xs text-on-surface-variant">
                    {new Date(log.created_at).toLocaleString('es-ES')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

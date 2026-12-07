'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { sanitizeGeneralText } from '@/lib/validation'
import Link from 'next/link'

type OrdenHistorica = {
  id: string
  taller_id: string
  placa: string
  cliente_nombre: string
  tipo_vehiculo: string | null
  estado: string
  total_calculado: number
  created_at: string
  motivo_cancelacion: string | null
  talleres: { nombre: string } | null
}

export default function HistoricoVehiculosPage() {
  const [ordenes, setOrdenes] = useState<OrdenHistorica[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [rol, setRol] = useState('')
  const [miTallerNombre, setMiTallerNombre] = useState('')
  const [loading, setLoading] = useState(true)

  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [filtroTaller, setFiltroTaller] = useState('todos')

  useEffect(() => {
    fetchHistorico()
  }, [])

  const fetchHistorico = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (!p || (p.rol !== 'admin' && p.rol !== 'jefe')) {
      setRol(p?.rol || '')
      setLoading(false)
      return
    }

    setRol(p.rol)

    let query = supabase
      .from('ordenes_trabajo')
      .select('id, taller_id, placa, cliente_nombre, tipo_vehiculo, estado, total_calculado, created_at, motivo_cancelacion, talleres(nombre)')
      .order('created_at', { ascending: false })
      .limit(300)

    if (p.rol === 'jefe' && p.taller_id) {
      query = query.eq('taller_id', p.taller_id)
      const { data: tSingle } = await supabase.from('talleres').select('nombre').eq('id', p.taller_id).single()
      if (tSingle) setMiTallerNombre(tSingle.nombre)
    } else if (p.rol === 'admin') {
      const { data: tList } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
      if (tList) setTalleres(tList)
    }

    const { data } = await query
    if (data) setOrdenes(data as any)
    setLoading(false)
  }

  const badgeEstado = (estado: string) => {
    switch (estado) {
      case 'revision':
        return <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-[10px] font-black uppercase">Inspección</span>
      case 'reparacion':
        return <span className="bg-orange-500/10 text-orange-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">En Operación</span>
      case 'listo':
        return <span className="bg-green-500/10 text-green-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">Listo para Entrega</span>
      case 'entregado':
        return <span className="bg-slate-200 text-slate-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Entregado</span>
      case 'cancelado':
        return <span className="bg-error-container text-error px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Cancelado</span>
      default:
        return <span className="bg-surface-container-high px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">{estado}</span>
    }
  }

  if (!loading && rol !== 'admin' && rol !== 'jefe') {
    return (
      <div className="p-16 text-center max-w-2xl mx-auto mt-10 bg-error/10 text-error rounded-3xl border border-error/20">
        <span className="material-symbols-outlined text-5xl mb-4">gavel</span>
        <h2 className="text-2xl font-black uppercase tracking-widest">Acceso Denegado</h2>
        <p className="font-medium mt-2">El historial de vehículos está restringido a Jefes de Taller y Super Administradores.</p>
      </div>
    )
  }

  const isSuperAdmin = rol === 'admin'

  const filtradas = ordenes.filter(o => {
    const term = busqueda.trim().toLowerCase()
    const matchText =
      !term ||
      o.placa.toLowerCase().includes(term) ||
      o.cliente_nombre.toLowerCase().includes(term)

    const matchEstado = filtroEstado === 'todos' || o.estado === filtroEstado
    const matchTaller = !isSuperAdmin || filtroTaller === 'todos' || o.taller_id === filtroTaller

    return matchText && matchEstado && matchTaller
  })

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between pb-4 border-b border-outline-variant/10 gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-[10px] font-black uppercase tracking-widest mb-2">
            <span className="material-symbols-outlined text-xs">
              {isSuperAdmin ? 'public' : 'store'}
            </span>
            {isSuperAdmin ? 'Bóveda Global de Franquicias' : `Bóveda de mi Taller • ${miTallerNombre}`}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-slate-700">history</span>
            {isSuperAdmin ? 'Registros Generales' : 'Historial de Vehículos'}
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            {isSuperAdmin
              ? 'Bóveda histórica de todos los vehículos atendidos en la red de franquicias.'
              : 'Registro histórico de todos los autos y motocicletas atendidos en tu sucursal.'}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className={`bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm grid grid-cols-1 ${isSuperAdmin ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 50))}
            placeholder="Buscar por placa o propietario..."
            className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-medium outline-none focus:border-primary"
          />
        </div>

        <select
          value={filtroEstado}
          onChange={e => setFiltroEstado(e.target.value)}
          className="bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold px-3 py-2.5 outline-none"
        >
          <option value="todos">Todos los Estados</option>
          <option value="revision">Inspección</option>
          <option value="reparacion">En Operación</option>
          <option value="listo">Listos para Entrega</option>
          <option value="entregado">Entregados</option>
          <option value="cancelado">Cancelados</option>
        </select>

        {isSuperAdmin && (
          <select
            value={filtroTaller}
            onChange={e => setFiltroTaller(e.target.value)}
            className="bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold px-3 py-2.5 outline-none"
          >
            <option value="todos">Todas las Sucursales</option>
            {talleres.map(t => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>
      ) : (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-surface-container-high border-b border-outline-variant/10">
              <tr>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Ticket ID</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Ingreso</th>
                {isSuperAdmin && <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Franquicia</th>}
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Vehículo / Placa</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Estado</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Presupuesto</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Controles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {filtradas.map(ord => (
                <tr key={ord.id} className="hover:bg-surface-container-low transition-colors">
                  <td className="px-6 py-4">
                    <span className="text-xs font-mono font-bold text-outline uppercase">{ord.id.split('-')[0]}</span>
                  </td>
                  <td className="px-6 py-4 text-xs font-bold text-on-surface-variant">
                    {new Date(ord.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </td>
                  {isSuperAdmin && (
                    <td className="px-6 py-4">
                      <span className="text-sm font-bold text-slate-800">{ord.talleres?.nombre || 'Sede No Registrada'}</span>
                    </td>
                  )}
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-primary">
                        {ord.tipo_vehiculo === 'moto' ? 'two_wheeler' : 'directions_car'}
                      </span>
                      <span className="text-sm font-black font-mono text-on-surface uppercase">{ord.placa}</span>
                    </div>
                    <span className="text-[10px] block text-on-surface-variant mt-1 font-bold">
                      <span className="material-symbols-outlined text-[10px]">person</span> {ord.cliente_nombre}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {badgeEstado(ord.estado)}
                    {ord.estado === 'cancelado' && ord.motivo_cancelacion && (
                      <p className="text-[9px] text-error mt-1 max-w-[150px] truncate" title={ord.motivo_cancelacion}>
                        Motivo: {ord.motivo_cancelacion}
                      </p>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-mono font-black text-green-700">Bs. {Number(ord.total_calculado).toFixed(2)}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/admin/ordenes/${ord.id}`} className="text-primary font-bold text-xs uppercase tracking-widest hover:underline flex items-center justify-end gap-1">
                      Revisar <span className="material-symbols-outlined text-sm">open_in_new</span>
                    </Link>
                  </td>
                </tr>
              ))}
              {filtradas.length === 0 && (
                <tr>
                  <td colSpan={isSuperAdmin ? 7 : 6} className="p-8 text-center text-outline font-bold">
                    No hay registros bajo esta categoría.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

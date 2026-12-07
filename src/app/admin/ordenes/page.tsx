'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { motion } from 'framer-motion'

type OrdenResumen = {
  id: string
  placa: string
  cliente_nombre: string
  estado: string
  total_calculado: number
  created_at: string
  evidencias: { url_foto: string }[]
}

export default function TableroOrdenesPage() {
  const [ordenes, setOrdenes] = useState<OrdenResumen[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchOrdenes = async () => {
      const { data: ord_data } = await supabase
        .from('ordenes_trabajo')
        .select('id, placa, cliente_nombre, estado, total_calculado, created_at, evidencias(url_foto)')
        .is('deleted_at', null)
        .in('estado', ['revision', 'reparacion', 'listo'])
        .order('created_at', { ascending: false })

      if (ord_data) setOrdenes(ord_data)
      setLoading(false)
    }

    fetchOrdenes()

    const channel = supabase.channel('realtime_ordenes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes_trabajo' }, fetchOrdenes)
      .subscribe()

    return () => {
       supabase.removeChannel(channel)
    }
  }, [])

  const getColumna = (estadoTarget: string, bgClass: string, textTitle: string, iconStr: string) => {
    const filtradas = ordenes.filter(o => o.estado === estadoTarget)
    return (
      <div className={`p-4 rounded-xl shadow-inner min-h-[220px] md:min-h-[500px] border border-outline-variant/10 ${bgClass}`}>
        <h3 className="font-black text-on-surface mb-6 uppercase tracking-widest text-xs flex items-center justify-between">
          <span className="flex items-center gap-2"><span className="material-symbols-outlined text-sm">{iconStr}</span> {textTitle}</span>
          <span className="bg-surface-container-high px-2 py-0.5 rounded-full text-[10px]">{filtradas.length}</span>
        </h3>
        <div className="space-y-4">
          {filtradas.map(orden => (
            <Link 
              href={`/admin/ordenes/${orden.id}`} 
              key={orden.id}
              className="block bg-surface-container-lowest p-4 rounded-xl shadow-sm border border-outline-variant/10 hover:-translate-y-1 transition-transform group"
            >
              <div className="flex justify-between items-start mb-3">
                 <span className="text-xl font-mono font-black uppercase tracking-tighter text-on-surface">{orden.placa}</span>
                 <span className="material-symbols-outlined text-outline group-hover:text-primary transition-colors">east</span>
              </div>
              
              {orden.evidencias && orden.evidencias[0] && (
                 <img 
                    src={orden.evidencias[0].url_foto} 
                    className="w-full h-24 object-cover rounded-lg mb-3 border border-outline-variant/20 grayscale group-hover:grayscale-0 transition-all opacity-80" 
                    alt="Intro"
                 />
              )}
              
              <div className="text-sm font-bold text-on-surface-variant flex items-center gap-2 mb-1">
                 <span className="material-symbols-outlined text-[14px]">person</span> {orden.cliente_nombre}
              </div>
              {orden.total_calculado > 0 && (
                <div className="text-xs font-black text-green-700 mt-2 border-t border-outline-variant/10 pt-2 flex justify-between items-center">
                  <span>Presupuesto</span>
                  <span className="text-sm font-mono">Bs. {Number(orden.total_calculado).toFixed(2)}</span>
                </div>
              )}
            </Link>
          ))}
          {filtradas.length === 0 && (
            <div className="border border-dashed border-outline-variant/30 rounded-xl p-6 text-center text-outline-variant">
              Vacío
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto w-full">
      <div className="flex flex-col md:flex-row items-start md:items-end justify-between mb-6 sm:mb-8 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1">Operaciones de Taller</h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">Tablero de seguimiento activo de los vehículos actualmente en atención.</p>
        </div>
        <div className="flex w-full md:w-auto">
           <Link 
             href="/admin/ordenes/nuevo"
             className="w-full md:w-auto justify-center px-6 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary text-sm font-black tracking-tight active:scale-95 transition-all flex items-center gap-2"
           >
             <span className="material-symbols-outlined text-sm">directions_car</span> Recepción de Vehículo
           </Link>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {getColumna('revision', 'bg-surface-container-low', 'Inspección', 'search')}
          {getColumna('reparacion', 'bg-primary-fixed-dim/10', 'En Reparación', 'build')}
          {getColumna('listo', 'bg-green-50', 'Listo / Por Cobrar', 'check_circle')}
        </div>
      )}
    </div>
  )
}

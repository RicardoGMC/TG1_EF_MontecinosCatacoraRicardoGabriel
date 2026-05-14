'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { motion } from 'framer-motion'

export default function AuditoriaLogsPage() {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [rol, setRol] = useState('')

  useEffect(() => {
    fetchLogs()
  }, [])

  const fetchLogs = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: p } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
    if (p) setRol(p.rol)

    if (p && p.rol === 'admin') {
      const { data } = await supabase
        .from('auditoria_logs')
        .select(`
          id, 
          accion, 
          tabla_afectada, 
          detalles, 
          created_at,
          talleres ( nombre ),
          usuario_id
        `)
        .order('created_at', { ascending: false })
        .limit(50)
      
      if (data) setLogs(data)
    }
    setLoading(false)
  }

  if (loading) return <div className="p-8 text-center"><span className="material-symbols-outlined animate-spin text-4xl text-outline mt-10">sync</span></div>
  
  if (rol !== 'admin') {
    return (
      <div className="p-16 text-center max-w-2xl mx-auto mt-10 bg-error/10 text-error rounded-3xl border border-error/20">
         <span className="material-symbols-outlined text-5xl mb-4">gavel</span>
         <h2 className="text-2xl font-black uppercase tracking-widest">Acceso Denegado</h2>
         <p className="font-medium mt-2">Esta sección clasificada está restringida mediante RLS para el rol Supremo.</p>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full">
      <div className="mb-8 flex flex-col md:flex-row items-end justify-between">
        <div>
          <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
             <span className="material-symbols-outlined text-4xl text-blue-600">policy</span> Auditoría Central
          </h1>
          <p className="text-on-surface-variant font-medium">Registro indetectable e inmutable de eventos ejecutados por la estructura de la Franquicia.</p>
        </div>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm overflow-hidden">
        <table className="w-full text-left">
           <thead className="bg-surface-container-high border-b border-outline-variant/10">
              <tr>
                 <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Evento</th>
                 <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Ubicación / Autor</th>
                 <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Trace Detallado</th>
                 <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant hidden md:table-cell text-right">Timestamp</th>
              </tr>
           </thead>
           <tbody className="divide-y divide-outline-variant/10">
              {logs.map(log => (
                 <tr key={log.id} className="hover:bg-surface-container-low transition-colors">
                    <td className="px-5 py-4">
                       <span className="px-2 py-1 rounded bg-secondary-container text-on-secondary-container text-[9px] font-black tracking-widest uppercase">
                         {log.accion}
                       </span>
                       <p className="text-[10px] text-outline mt-2 font-mono">{log.id.split('-')[0]}</p>
                    </td>
                    <td className="px-5 py-4">
                       <p className="text-sm font-bold text-on-surface flex items-center gap-1"><span className="material-symbols-outlined text-xs">store</span> {log.talleres?.nombre || 'General'}</p>
                       <p className="text-xs text-on-surface-variant font-medium flex items-center gap-1 mt-1"><span className="material-symbols-outlined text-xs">person</span> {log.usuario_id?.split('-')[0] || 'Sistema'}</p>
                    </td>
                    <td className="px-5 py-4">
                       <p className="text-sm font-bold text-on-surface max-w-sm">{log.detalles}</p>
                       <p className="text-[10px] text-outline mt-1 font-mono">Tabla: {log.tabla_afectada}</p>
                    </td>
                    <td className="px-5 py-4 text-right hidden md:table-cell font-mono text-xs text-on-surface-variant">
                       {new Date(log.created_at).toLocaleString()}
                    </td>
                 </tr>
              ))}
           </tbody>
        </table>
      </div>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { validateDate } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Link from 'next/link'
import { motion } from 'framer-motion'

export default function TalleresPage() {
  const [talleres, setTalleres] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [dateDrafts, setDateDrafts] = useState<Record<string, string>>({})
  const [dateTouched, setDateTouched] = useState<Record<string, boolean>>({})

  const fetchTalleres = async () => {
    const { data } = await supabase.from('talleres').select('*').order('created_at', { ascending: false })
    if (data) {
      setTalleres(data)
      const initialDrafts: Record<string, string> = {}
      data.forEach((t: any) => {
        initialDrafts[t.id] = t.fecha_vencimiento || ''
      })
      setDateDrafts(initialDrafts)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchTalleres()
  }, [])

  const handleUpdateVencimiento = async (id: string, nuevaFecha: string) => {
    setDateDrafts(prev => ({ ...prev, [id]: nuevaFecha }))
    setDateTouched(prev => ({ ...prev, [id]: true }))

    const check = validateDate(nuevaFecha, {
      label: 'La fecha de vencimiento',
      min: '2020-01-01',
      max: '2100-12-31',
      required: false
    })
    if (!check.valid) return

    const { error } = await supabase
      .from('talleres')
      .update({ fecha_vencimiento: nuevaFecha || null })
      .eq('id', id)
    if (!error) fetchTalleres()
  }

  const checkStatus = (fechaStr: string | null) => {
    if (!fechaStr) return { color: 'text-green-600 bg-green-500/10', label: 'PERPETUO / ACTIVO' }
    const hoy = new Date()
    const limite = new Date(fechaStr + 'T23:59:59')
    const dias = Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 3600 * 24))
    
    if (dias <= 0) return { color: 'text-error bg-error-container', label: 'SUSPENDIDO (PAGO PENDIENTE)' }
    if (dias <= 3) return { color: 'text-yellow-600 bg-yellow-500/20 border border-yellow-500/50', label: `ALERTA: Vence en ${dias} día(s)` }
    return { color: 'text-primary bg-primary-container', label: `ACTIVO: ${dias} días restantes` }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 max-w-7xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1">Franquicias Activas</h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">Gestión administrativa de los talleres &quot;Mecánico Pro&quot;.</p>
        </div>
        <Link 
          href="/admin/talleres/nuevo"
          className="w-full sm:w-auto justify-center px-6 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary text-sm font-black tracking-tight active:scale-95 transition-all flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-sm">add_store</span> Registrar Nuevo Taller
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <span className="material-symbols-outlined animate-spin text-4xl text-outline-variant">sync</span>
        </div>
      ) : talleres.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/10 rounded-xl p-8 sm:p-16 text-center shadow-sm">
          <div className="w-16 h-16 bg-surface-container mx-auto rounded-full flex items-center justify-center mb-4">
            <span className="material-symbols-outlined text-3xl text-on-surface-variant">store_off</span>
          </div>
          <h3 className="text-xl font-bold text-on-surface">Sin Talleres Registrados</h3>
          <p className="text-on-surface-variant mt-2 max-w-md mx-auto">Comienza agregando tu primera sucursal para poder recibir autos, asignar mecánicos y gestionar inventarios.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {talleres.map((taller, i) => {
            const valFecha = dateDrafts[taller.id] ?? (taller.fecha_vencimiento || '')
            const fechaCheck = validateDate(valFecha, {
              label: 'La fecha de vencimiento',
              min: '2020-01-01',
              max: '2100-12-31',
              required: false
            })

            return (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                key={taller.id} 
                className="bg-surface-container-lowest p-6 rounded-xl border-l-4 border-tertiary-fixed-dim border border-outline-variant/10 shadow-sm flex flex-col justify-between group hover:border-l-primary transition-all"
              >
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    {taller.logo_url ? (
                      <img src={taller.logo_url} className="w-12 h-12 rounded-lg object-cover bg-surface-container border border-outline-variant/20" alt={taller.nombre} />
                    ) : (
                      <div className="w-12 h-12 bg-surface-container rounded-lg flex items-center justify-center border border-outline-variant/20">
                        <span className="material-symbols-outlined text-on-surface-variant text-xl">precision_manufacturing</span>
                      </div>
                    )}
                    <div>
                      <h3 className="text-lg font-bold text-on-surface leading-tight">{taller.nombre}</h3>
                      <p className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant pt-1">{taller.tipo || 'General'}</p>
                    </div>
                  </div>
                  <Link href={`/admin/talleres/${taller.id}/editar`} className="text-outline hover:text-primary transition-colors" title="Editar Taller Integral">
                    <span className="material-symbols-outlined text-xl">edit_note</span>
                  </Link>
                </div>

                <div className="space-y-3 mt-4 text-sm font-medium text-on-surface-variant">
                  {taller.telefono && (
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[16px]">call</span>
                      {taller.telefono}
                    </div>
                  )}
                  {taller.rescate_24h && (
                    <div className="flex items-center gap-2 text-on-primary-container">
                      <span className="material-symbols-outlined text-[16px]">emergency_share</span>
                      Asistencia 24 Horas Activa
                    </div>
                  )}
                </div>

                {/* Módulo de Suscripción / Soft Delete para Control Central */}
                <div className="mt-4 p-3 bg-surface-container rounded-lg border border-outline-variant/20">
                   <div className="flex flex-wrap justify-between items-center gap-1.5 mb-2">
                     <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Licencia Comercial (Fecha)</span>
                     {taller.fecha_vencimiento && (
                       <span className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-widest ${checkStatus(taller.fecha_vencimiento).color}`}>
                         {checkStatus(taller.fecha_vencimiento).label}
                       </span>
                     )}
                   </div>
                   <input 
                     type="date"
                     min="2020-01-01"
                     max="2100-12-31"
                     value={valFecha}
                     onChange={e => handleUpdateVencimiento(taller.id, e.target.value)}
                     className={getFieldClass(
                       'w-full bg-surface-container-low text-xs font-bold font-mono text-on-surface p-2 rounded-md outline-none transition-all cursor-pointer hover:bg-surface-container-high',
                       { touched: Boolean(dateTouched[taller.id]), hasValue: valFecha.length > 0, valid: fechaCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     touched={Boolean(dateTouched[taller.id])}
                     hasValue={valFecha.length > 0 && Boolean(dateTouched[taller.id])}
                     valid={fechaCheck.valid}
                     error={fechaCheck.error}
                     validText="Fecha de licencia actualizada"
                   />
                </div>
                
                <div className="mt-6 pt-4 border-t border-outline-variant/10 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-outline">ID: {taller.id.split('-')[0]}</span>
                  <Link href={`/admin/talleres/${taller.id}`} className="text-xs font-black uppercase tracking-widest text-tertiary-fixed-dim hover:text-primary transition-colors hover:bg-tertiary-container hover:text-on-tertiary-container px-3 py-1.5 rounded-md">
                    Administrar Personal
                  </Link>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}

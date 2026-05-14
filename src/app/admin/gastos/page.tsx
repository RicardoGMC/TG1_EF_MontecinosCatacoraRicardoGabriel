'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Swal from 'sweetalert2'

export default function GastosPage() {
  const [gastos, setGastos] = useState<any[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [loading, setLoading] = useState(true)

  const [form, setForm] = useState({
    concepto: 'Luz',
    detalles: '',
    monto: '',
    fecha_gasto: new Date().toISOString().split('T')[0]
  })

  useEffect(() => {
    fetchInit()
  }, [])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    
    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p) {
       setRol(p.rol)
       if (p.rol === 'admin') {
         const { data: t } = await supabase.from('talleres').select('id, nombre')
         if (t) setTalleres(t)
         if (t && t.length > 0) setTallerId(t[0].id)
       } else {
         setTallerId(p.taller_id)
       }
    }
    
    fetchGastos()
  }

  const fetchGastos = async () => {
    // Only fetch current tenant's gastos or all if admin
    const { data } = await supabase.from('gastos').select('*, talleres(nombre)').order('fecha_gasto', { ascending: false })
    if (data) setGastos(data)
    setLoading(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tallerId) return Swal.fire('Error', 'No hay sede seleccionada o asignada.', 'error')

    setLoading(true)
    const { error } = await supabase.from('gastos').insert({
      taller_id: tallerId,
      concepto: form.concepto,
      detalles: form.detalles,
      monto: parseFloat(form.monto),
      fecha_gasto: form.fecha_gasto
    })

    if (error) {
      Swal.fire('Rechazado', error.message, 'error')
    } else {
      setForm({ ...form, detalles: '', monto: '' })
      fetchGastos()
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Gasto sumado al balance.', showConfirmButton: false, timer: 2000 })
    }
    setLoading(false)
  }

  return (
    <div className="p-8 max-w-6xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-error">trending_down</span> Carga de Egresos
        </h1>
        <p className="text-on-surface-variant font-medium">Registra los pagos fijos, herramientas y suministros operativos del Taller.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-1">
           <form onSubmit={handleSubmit} className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm space-y-4">
              <h2 className="font-black text-lg text-on-surface pb-2 border-b border-outline-variant/10">Declarar Factura / Recibo</h2>
              
              {rol === 'admin' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Franquicia que Gasta</label>
                  <select value={tallerId} onChange={e=>setTallerId(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm">
                    {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Categoría de Egreso</label>
                <select value={form.concepto} onChange={e=>setForm({...form, concepto: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface">
                  <option value="Luz">Servicio: Luz / Energía</option>
                  <option value="Agua">Servicio: Agua</option>
                  <option value="Internet">Internet y Telefonía</option>
                  <option value="Alquiler">Suelo / Alquiler</option>
                  <option value="Herramientas">Ferretería / Herramientas</option>
                  <option value="Otros">Varios / Caja Chica</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Monto a Restar ($)</label>
                <input required min="1" step="0.01" type="number" value={form.monto} onChange={e=>setForm({...form, monto: e.target.value})} className="w-full bg-surface-container-low border-error/50 focus:ring-error rounded-lg text-lg font-mono text-error font-black" placeholder="Ej: 45.50" />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Fecha de Facturación</label>
                <input required type="date" value={form.fecha_gasto} onChange={e=>setForm({...form, fecha_gasto: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"/>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Anotaciones</label>
                <textarea rows={2} value={form.detalles} onChange={e=>setForm({...form, detalles: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm" placeholder="Razón del gasto..."></textarea>
              </div>

              <button disabled={loading} type="submit" className="w-full py-3 bg-error text-white font-black tracking-tight rounded-xl active:scale-95 transition-all flex items-center justify-center gap-2 hover:bg-red-700">
                <span className="material-symbols-outlined text-sm">payments</span> Descomptar Dinero
              </button>
           </form>
        </div>

        <div className="md:col-span-2 space-y-4">
           {loading ? <div className="text-center p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div> : (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-surface-container-high border-b border-outline-variant/10">
                     <tr>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Info Gasto</th>
                       {rol === 'admin' && <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Sede</th>}
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Monto Extraído</th>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant hidden md:table-cell">Fecha Registro</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                     {gastos.length === 0 ? (
                       <tr><td colSpan={4} className="p-8 text-center text-sm font-medium text-outline">Sin egresos declarados recientemente.</td></tr>
                     ) : gastos.map(g => (
                       <tr key={g.id} className="hover:bg-surface-container-low transition-colors">
                          <td className="px-6 py-4">
                            <span className="text-sm font-bold text-on-surface">{g.concepto}</span>
                            <p className="text-[10px] text-on-surface-variant font-medium mt-1 uppercase max-w-[200px] truncate">{g.detalles || 'Sin detalles'}</p>
                          </td>
                          {rol === 'admin' && <td className="px-6 py-4 text-xs font-bold text-slate-600">{g.talleres?.nombre}</td>}
                          <td className="px-6 py-4 text-error font-black font-mono">-${g.monto.toFixed(2)}</td>
                          <td className="px-6 py-4 text-xs text-on-surface-variant hidden md:table-cell font-mono">{g.fecha_gasto}</td>
                       </tr>
                     ))}
                  </tbody>
                </table>
              </div>
           )}
        </div>
      </div>
    </div>
  )
}

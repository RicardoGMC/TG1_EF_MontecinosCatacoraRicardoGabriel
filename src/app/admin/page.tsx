'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true)
  const [metrics, setMetrics] = useState({
    revenue: 0,
    expenses: 0,
    activeRepairs: 0,
    newCustomers: 0
  })

  useEffect(() => {
    fetchMetrics()
  }, [])

  const fetchMetrics = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    let tallerFilter = null
    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p && p.rol !== 'admin') {
      tallerFilter = p.taller_id
    }

    // Ingresos: 'listo' o 'entregado'
    let qIng = supabase.from('ordenes_trabajo').select('total_calculado').in('estado', ['listo', 'entregado'])
    if (tallerFilter) qIng = qIng.eq('taller_id', tallerFilter)
    const { data: ingData } = await qIng
    const ingresos = ingData ? ingData.reduce((a, b) => a + Number(b.total_calculado), 0) : 0

    // Egresos: gastos
    let qEgr = supabase.from('gastos').select('monto')
    if (tallerFilter) qEgr = qEgr.eq('taller_id', tallerFilter)
    const { data: egrData } = await qEgr
    const egresos = egrData ? egrData.reduce((a, b) => a + Number(b.monto), 0) : 0

    // Active Repairs: 'revision' y 'reparacion'
    let qRep = supabase.from('ordenes_trabajo').select('id', { count: 'exact' }).in('estado', ['revision', 'reparacion'])
    if (tallerFilter) qRep = qRep.eq('taller_id', tallerFilter)
    const { count: actRep } = await qRep

    // New Customers (this week). For simplicity, just total distinct orders
    let qCust = supabase.from('ordenes_trabajo').select('id', { count: 'exact' })
    if (tallerFilter) qCust = qCust.eq('taller_id', tallerFilter)
    const { count: newCust } = await qCust

    setMetrics({
      revenue: ingresos,
      expenses: egresos,
      activeRepairs: actRep || 0,
      newCustomers: newCust || 0
    })

    setLoading(false)
  }

  const getMargin = () => {
    if (metrics.revenue === 0) return 0
    const profit = metrics.revenue - metrics.expenses
    return ((profit / metrics.revenue) * 100).toFixed(0)
  }

  if (loading) {
     return <div className="p-10 flex justify-center"><span className="material-symbols-outlined animate-spin text-5xl text-outline">sync</span></div>
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full">
      {/* Overview Head */}
      <div className="flex items-end justify-between mb-10">
        <div>
          <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-2">Panel de Control General</h1>
          <p className="text-on-surface-variant font-medium">Radiografía financiera y operacional en tiempo real.</p>
        </div>
        <button className="hidden md:flex bg-secondary-container text-on-secondary-container px-6 py-3 rounded-lg font-bold items-center gap-2 hover:bg-secondary hover:text-on-secondary transition-colors">
          <span className="material-symbols-outlined">filter_list</span> Filtrar
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
        {/* Metric 1 */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-blue-600 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-6">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Facturación Bruta</p>
            <div className="bg-blue-100 text-blue-700 p-1.5 rounded">
              <span className="material-symbols-outlined text-sm">universal_currency_alt</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">${metrics.revenue.toFixed(2)}</h2>
            <p className="text-xs font-bold text-green-600 mt-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">trending_up</span> Estimado actual
            </p>
          </div>
        </motion.div>

        {/* Metric 2 */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-slate-400 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-6">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Egresos Operacionales</p>
            <div className="bg-slate-100 text-slate-700 p-1.5 rounded">
              <span className="material-symbols-outlined text-sm">receipt_long</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">${metrics.expenses.toFixed(2)}</h2>
            <p className="text-xs font-bold text-slate-500 mt-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">horizontal_rule</span> Basado en facturas
            </p>
          </div>
        </motion.div>

        {/* Metric 3 */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-blue-200 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-6">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Ticket de Clientes</p>
            <div className="bg-blue-900 text-white p-1.5 rounded">
              <span className="material-symbols-outlined text-sm">group_add</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">{metrics.newCustomers}</h2>
            <p className="text-xs font-bold text-green-600 mt-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">trending_up</span> Ingresos históricos
            </p>
          </div>
        </motion.div>

        {/* Metric 4 */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-orange-500 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-6">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Unidades en Taller</p>
            <div className="bg-orange-900 text-white p-1.5 rounded">
              <span className="material-symbols-outlined text-sm">build</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">{metrics.activeRepairs}</h2>
            <p className="text-xs font-bold text-orange-600 mt-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">warning</span> Reparaciones en curso
            </p>
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
        <div className="col-span-1 lg:col-span-2 bg-surface-container-lowest p-8 rounded-3xl border border-outline-variant/10 shadow-sm relative overflow-hidden">
           <h3 className="text-lg font-black text-on-surface mb-2">Visión del Mes</h3>
           <p className="text-xs text-on-surface-variant mb-12">Gráfico referencial del comportamiento financiero.</p>
           
           <div className="h-48 w-full flex items-end space-x-2 md:space-x-8 mt-10">
              <div className="w-1/4 bg-blue-100/50 rounded-t-sm h-[30%] relative group transition-all hover:bg-blue-100"></div>
              <div className="w-1/4 bg-blue-100/50 rounded-t-sm h-[45%] relative group transition-all hover:bg-blue-100"></div>
              <div className="w-1/4 bg-blue-100/50 rounded-t-sm h-[20%] relative group transition-all hover:bg-blue-100"></div>
              <div className="w-1/4 bg-blue-100/50 rounded-t-sm h-[60%] relative group transition-all hover:bg-blue-100"></div>
              <div className="w-1/4 bg-blue-900 rounded-t-sm h-[90%] relative shadow-lg"></div>
           </div>
        </div>

        <div className="col-span-1 bg-surface-container-lowest p-8 rounded-3xl border border-outline-variant/10 shadow-sm flex flex-col justify-between">
           <div>
              <h3 className="text-lg font-black text-on-surface mb-2">Margen ROI Operativo</h3>
              <p className="text-xs text-on-surface-variant">Eficiencia del taller (Ingresos vs Egresos).</p>
           </div>
           
           <div className="flex-1 flex items-center justify-center my-8">
              <div className="relative w-40 h-40 rounded-3xl border-8 border-orange-900/10 flex items-center justify-center overflow-hidden">
                 <div className="absolute inset-0 bg-blue-900" style={{ clipPath: `polygon(0 ${100 - Number(getMargin())}%, 100% ${100 - Number(getMargin())}%, 100% 100%, 0 100%)` }}></div>
                 <div className="relative z-10 bg-white m-3 rounded-2xl inset-0 absolute flex flex-col items-center justify-center shadow-inner">
                    <p className="text-[10px] font-black uppercase text-outline tracking-wider">MARGEN</p>
                    <p className="text-3xl font-black font-mono text-on-surface">{getMargin()}%</p>
                 </div>
              </div>
           </div>
        </div>
      </div>
    </div>
  )
}

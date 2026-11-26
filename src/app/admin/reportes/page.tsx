'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getCurrentMonthISO, validateMonth, validateSelect } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'

export default function ReportesPage() {
  const [loading, setLoading] = useState(false)
  const [ingresos, setIngresos] = useState(0)
  const [egresos, setEgresos] = useState(0)
  const [mes, setMes] = useState(getCurrentMonthISO())
  const [mesTouched, setMesTouched] = useState(false)
  const [tallerNombre, setTallerNombre] = useState('Todas las Sucursales')
  const [printMode, setPrintMode] = useState(false)
  
  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])
  const [tallerId, setTallerId] = useState<string>('')

  const tallerCheck = validateSelect(tallerId, 'una franquicia')
  const mesLocked = rol === 'admin' && !tallerCheck.valid
  const mesCheck = validateMonth(mes, {
    label: 'El mes de corte',
    min: '2020-01',
    max: '2100-12'
  })

  useEffect(() => {
    fetchInit()
  }, [])

  useEffect(() => {
    if (rol && mesCheck.valid && (!mesLocked)) {
      generarReporte()
    }
  }, [mes, tallerId, rol])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p) {
       setRol(p.rol)
       if (p.rol === 'admin') {
          const { data: t } = await supabase.from('talleres').select('id, nombre')
          if (t && t.length > 0) {
             setTalleres(t)
             setTallerId(t[0].id)
          }
       } else {
          setTallerId(p.taller_id)
       }
    }
  }

  const generarReporte = async () => {
    if (!mesCheck.valid) return
    setLoading(true)
    const [year, month] = mes.split('-')

    const start_date = `${mes}-01T00:00:00Z`
    const end_date = new Date(parseInt(year, 10), parseInt(month, 10), 0).toISOString()

    if (rol === 'admin') {
       const tt = talleres.find(x => x.id === tallerId)
       if (tt) setTallerNombre(tt.nombre)
    } else if (tallerId) {
       const { data: t } = await supabase.from('talleres').select('nombre').eq('id', tallerId).single()
       if (t) setTallerNombre(t.nombre)
    }

    let qOrds = supabase
      .from('ordenes_trabajo')
      .select('total_calculado')
      .in('estado', ['listo', 'entregado'])
      .gte('created_at', start_date)
      .lte('created_at', end_date)
      
    if (tallerId) qOrds = qOrds.eq('taller_id', tallerId)
    const { data: ords } = await qOrds
    
    const sumIng = ords ? ords.reduce((a, b) => a + Number(b.total_calculado), 0) : 0
    setIngresos(sumIng)

    let qGsts = supabase
      .from('gastos')
      .select('monto')
      .gte('fecha_gasto', start_date.split('T')[0])
      .lte('fecha_gasto', end_date.split('T')[0])
      
    if (tallerId) qGsts = qGsts.eq('taller_id', tallerId)
    const { data: gsts } = await qGsts
      
    const sumEgr = gsts ? gsts.reduce((a, b) => a + Number(b.monto), 0) : 0
    setEgresos(sumEgr)
    
    setLoading(false)
  }

  const handlePrint = () => {
    if (!mesCheck.valid) return
    setPrintMode(true)
    setTimeout(() => {
      window.print()
      setPrintMode(false)
    }, 500)
  }

  const totalBeneficio = ingresos - egresos
  const isLoss = totalBeneficio < 0

  return (
    <div className={`p-8 max-w-4xl mx-auto w-full ${printMode ? 'bg-white text-black' : ''}`}>
      {/* Ocultar en impresión */}
      {!printMode && (
        <div className="mb-8 space-y-2">
          <div className="flex flex-col md:flex-row items-end justify-between gap-4">
            <div>
              <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
                <span className="material-symbols-outlined text-4xl text-green-600">request_quote</span> Balances Mensuales
              </h1>
              <p className="text-on-surface-variant font-medium">Extrae el balance general de rentabilidad P&amp;L de la franquicia.</p>
            </div>
            <div className="flex flex-wrap bg-surface-container-low p-3 rounded-xl gap-3 items-end">
               {rol === 'admin' && (
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">1. Franquicia (Sede)</label>
                    <select
                      value={tallerId}
                      onChange={e => setTallerId(e.target.value)}
                      className={getFieldClass(
                        'bg-surface-container-highest rounded-lg text-sm font-mono p-2 max-w-[200px] outline-none transition-all',
                        { touched: true, hasValue: tallerId.length > 0, valid: tallerCheck.valid }
                      )}
                    >
                      {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                    </select>
                  </div>
               )}
               <div>
                 <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Corte (Mes) *</label>
                 <input
                   type="month"
                   min="2020-01"
                   max="2100-12"
                   disabled={mesLocked}
                   value={mes}
                   onChange={e => {
                     setMes(e.target.value)
                     setMesTouched(true)
                   }}
                   className={getFieldClass(
                     'bg-surface-container-highest rounded-lg text-sm font-mono p-2 outline-none transition-all',
                     { locked: mesLocked, touched: mesTouched, hasValue: mes.length > 0, valid: mesCheck.valid }
                   )}
                 />
               </div>
               <button
                 onClick={handlePrint}
                 disabled={mesLocked || !mesCheck.valid}
                 className="px-6 py-2 h-10 bg-primary text-on-primary rounded-lg font-black tracking-tight text-sm active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
               >
                 <span className="material-symbols-outlined text-sm">print</span> Exportar PDF
               </button>
            </div>
          </div>
          <div className="flex justify-end">
            <FieldFeedback
              locked={mesLocked}
              lockedBy="Franquicia (Sede)"
              touched={mesTouched}
              hasValue={mes.length > 0 && mesTouched}
              valid={mesCheck.valid}
              error={mesCheck.error}
              validText="Periodo mensual válido"
            />
          </div>
        </div>
      )}

      {/* Papel de Reporte */}
      <div className={`bg-surface-container-lowest p-10 rounded-3xl border border-outline-variant/20 shadow-xl ${printMode ? 'shadow-none border-none' : ''}`}>
         {loading ? <div className="text-center py-20"><span className="material-symbols-outlined animate-spin text-4xl">sync</span></div> : (
           <>
              <div className="flex justify-between items-start border-b-2 border-outline-variant/30 pb-8 mb-8">
                 <div>
                    <h2 className="text-3xl font-black tracking-tighter text-on-surface uppercase">{tallerNombre}</h2>
                    <p className="text-on-surface-variant font-mono font-bold mt-2">Reporte de Flujo de Efectivo</p>
                 </div>
                 <div className="text-right">
                    <p className="text-xs uppercase tracking-widest text-outline-variant font-black">Periodo Fiscal</p>
                    <p className="text-xl font-bold font-mono text-on-surface mt-1">{mes || '---'}</p>
                 </div>
              </div>

              <div className="space-y-6 mb-12">
                 <div className="flex justify-between items-center p-6 bg-green-50 rounded-xl border border-green-100">
                    <div className="flex items-center gap-3 text-green-800">
                       <span className="material-symbols-outlined">moving</span>
                       <span className="font-black uppercase tracking-widest text-sm">Ingresos Brutos (Reparaciones)</span>
                    </div>
                    <span className="text-3xl font-mono font-black text-green-700">+${ingresos.toFixed(2)}</span>
                 </div>

                 <div className="flex justify-between items-center p-6 bg-red-50 rounded-xl border border-red-100">
                    <div className="flex items-center gap-3 text-red-800">
                       <span className="material-symbols-outlined">trending_down</span>
                       <span className="font-black uppercase tracking-widest text-sm">Egresos Operativos (Gastos)</span>
                    </div>
                    <span className="text-3xl font-mono font-black text-red-700">-${egresos.toFixed(2)}</span>
                 </div>
              </div>

              <div className="border-t-4 border-slate-900 pt-8 flex justify-between items-end">
                 <div>
                    <p className="text-sm font-black text-on-surface-variant uppercase tracking-widest">Utilidad Neta P&amp;L</p>
                    <p className="text-xs text-outline mt-1 font-medium italic">Base Imponible antes de impuestos</p>
                 </div>
                 <span className={`text-6xl font-black font-mono tracking-tighter ${isLoss ? 'text-red-600' : 'text-slate-900'}`}>
                    ${totalBeneficio.toFixed(2)}
                 </span>
              </div>
           </>
         )}
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body * { visibility: hidden; }
          main { margin:0; padding:0; }
          .max-w-4xl { max-w: 100% !important; }
          .p-8 { padding: 0 !important; }
          .bg-surface-container-lowest { display: block; visibility: visible; position: absolute; left: 0; top: 0; width: 100%; border:none; box-shadow:none; }
          .bg-surface-container-lowest * { visibility: visible; }
        }
      `}} />
    </div>
  )
}

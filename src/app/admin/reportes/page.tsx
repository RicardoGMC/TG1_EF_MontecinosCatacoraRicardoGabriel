'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getCurrentMonthISO, validateMonth, validateSelect } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'

export default function ReportesPage() {
  const [loading, setLoading] = useState(false)
  const [ingresosOrdenes, setIngresosOrdenes] = useState(0)
  const [ingresosPOS, setIngresosPOS] = useState(0)
  const [costoRepuestos, setCostoRepuestos] = useState(0)
  const [egresosOperativos, setEgresosOperativos] = useState(0)

  const [mes, setMes] = useState(getCurrentMonthISO())
  const [mesTouched, setMesTouched] = useState(false)
  const [tallerNombre, setTallerNombre] = useState('Todas las Sucursales (Consolidado)')
  const [printMode, setPrintMode] = useState(false)

  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])
  const [tallerId, setTallerId] = useState<string>('todos')

  const tallerCheck = rol === 'admin' ? { valid: true, error: '' } : validateSelect(tallerId, 'una franquicia')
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
    if (rol && mesCheck.valid && !mesLocked) {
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
        const { data: t } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
        if (t) setTalleres(t)
        setTallerId('todos')
      } else if (p.taller_id) {
        setTallerId(p.taller_id)
      }
    }
  }

  const generarReporte = async () => {
    if (!mesCheck.valid) return
    setLoading(true)
    const [year, month] = mes.split('-')
    const yNum = parseInt(year, 10)
    const mNum = parseInt(month, 10)

    const startISO = new Date(yNum, mNum - 1, 1, 0, 0, 0).toISOString()
    const endISO = new Date(yNum, mNum, 0, 23, 59, 59, 999).toISOString()
    const startDateOnly = `${mes}-01`
    const lastDay = String(new Date(yNum, mNum, 0).getDate()).padStart(2, '0')
    const endDateOnly = `${mes}-${lastDay}`

    const filterSingleBranch = rol !== 'admin' || (tallerId && tallerId !== 'todos')

    if (rol === 'admin') {
      if (tallerId === 'todos') {
        setTallerNombre('Todas las Sucursales (Consolidado)')
      } else {
        const tt = talleres.find(x => x.id === tallerId)
        if (tt) setTallerNombre(tt.nombre)
      }
    } else if (tallerId && tallerId !== 'todos') {
      const { data: t } = await supabase.from('talleres').select('nombre').eq('id', tallerId).single()
      if (t) setTallerNombre(t.nombre)
    }

    // 1. Órdenes de Trabajo liquidadas + costo de compra de sus repuestos
    let qOrds = supabase
      .from('ordenes_trabajo')
      .select('total_calculado, repuestos(cantidad, costo_unitario)')
      .is('deleted_at', null)
      .in('estado', ['listo', 'entregado'])
      .gte('created_at', startISO)
      .lte('created_at', endISO)

    if (filterSingleBranch && tallerId !== 'todos') qOrds = qOrds.eq('taller_id', tallerId)

    // 2. Ventas Directas en Mostrador POS (completadas) + costo de compra de ítems
    let qVen = supabase
      .from('ventas_directas')
      .select('total, ventas_items(cantidad, costo_unitario)')
      .eq('estado', 'completada')
      .gte('created_at', startISO)
      .lte('created_at', endISO)

    if (filterSingleBranch && tallerId !== 'todos') qVen = qVen.eq('taller_id', tallerId)

    // 3. Gastos Operativos
    let qGsts = supabase
      .from('gastos')
      .select('monto')
      .gte('fecha_gasto', startDateOnly)
      .lte('fecha_gasto', endDateOnly)

    if (filterSingleBranch && tallerId !== 'todos') qGsts = qGsts.eq('taller_id', tallerId)

    const [{ data: ords }, { data: vens }, { data: gsts }] = await Promise.all([qOrds, qVen, qGsts])

    let sumOrd = 0
    let costOrd = 0
    if (ords) {
      for (const o of ords as any[]) {
        sumOrd += Number(o.total_calculado || 0)
        for (const r of o.repuestos || []) {
          costOrd += Number(r.costo_unitario || 0) * Number(r.cantidad || 0)
        }
      }
    }

    let sumPos = 0
    let costPos = 0
    if (vens) {
      for (const v of vens as any[]) {
        sumPos += Number(v.total || 0)
        for (const it of v.ventas_items || []) {
          costPos += Number(it.costo_unitario || 0) * Number(it.cantidad || 0)
        }
      }
    }

    const sumEgr = gsts ? gsts.reduce((a, b) => a + Number(b.monto || 0), 0) : 0

    setIngresosOrdenes(sumOrd)
    setIngresosPOS(sumPos)
    setCostoRepuestos(costOrd + costPos)
    setEgresosOperativos(sumEgr)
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

  const facturacionBruta = ingresosOrdenes + ingresosPOS
  const totalBeneficio = facturacionBruta - costoRepuestos - egresosOperativos
  const isLoss = totalBeneficio < 0

  return (
    <div className={`p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full ${printMode ? 'bg-white text-black' : ''}`}>
      {!printMode && (
        <div className="mb-6 sm:mb-8 space-y-2">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
                <span className="material-symbols-outlined text-2xl sm:text-4xl text-emerald-600">request_quote</span>
                Balances Mensuales
              </h1>
              <p className="text-sm sm:text-base text-on-surface-variant font-medium">
                Estado mensual consolidado de Servicios, Ventas POS, Costo de Repuestos y Gastos Operativos.
              </p>
            </div>

            <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap bg-surface-container-low p-3 rounded-xl gap-3 sm:items-end">
              {rol === 'admin' && (
                <div className="w-full sm:w-auto">
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                    1. Franquicia (Sede)
                  </label>
                  <select
                    value={tallerId}
                    onChange={e => setTallerId(e.target.value)}
                    className="w-full sm:max-w-[220px] bg-surface-container-highest rounded-lg text-sm font-bold p-2 outline-none transition-all"
                  >
                    <option value="todos">Todas las Sucursales</option>
                    {talleres.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="w-full sm:w-auto">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                  Corte (Mes) *
                </label>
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
                    'w-full sm:w-auto bg-surface-container-highest rounded-lg text-sm font-mono p-2 outline-none transition-all',
                    { locked: mesLocked, touched: mesTouched, hasValue: mes.length > 0, valid: mesCheck.valid }
                  )}
                />
              </div>

              <button
                onClick={handlePrint}
                disabled={mesLocked || !mesCheck.valid}
                className="w-full sm:w-auto justify-center px-6 py-2 h-10 bg-primary text-on-primary rounded-lg font-black tracking-tight text-sm active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
      <div
        className={`bg-surface-container-lowest p-5 sm:p-10 rounded-2xl sm:rounded-3xl border border-outline-variant/20 shadow-xl ${
          printMode ? 'shadow-none border-none' : ''
        }`}
      >
        {loading ? (
          <div className="text-center py-20">
            <span className="material-symbols-outlined animate-spin text-4xl">sync</span>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row justify-between items-start gap-3 border-b-2 border-outline-variant/30 pb-6 sm:pb-8 mb-6 sm:mb-8">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tighter text-on-surface uppercase">
                  {tallerNombre}
                </h2>
                <p className="text-xs sm:text-base text-on-surface-variant font-mono font-bold mt-1.5 sm:mt-2">
                  Estado de Resultados (Ganancias y Pérdidas)
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs uppercase tracking-widest text-outline-variant font-black">Periodo</p>
                <p className="text-lg sm:text-xl font-bold font-mono text-on-surface mt-0.5 sm:mt-1">{mes || '---'}</p>
              </div>
            </div>

            <div className="space-y-3.5 sm:space-y-4 mb-8 sm:mb-10">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 sm:p-5 bg-emerald-50 rounded-xl border border-emerald-100">
                <div className="flex items-center gap-3 text-emerald-900">
                  <span className="material-symbols-outlined shrink-0">handyman</span>
                  <span className="font-black uppercase tracking-wider text-xs sm:text-sm">
                    Ingresos por Servicios y Órdenes de Taller
                  </span>
                </div>
                <span className="text-lg sm:text-2xl font-mono font-black text-emerald-700 self-end sm:self-auto">
                  +Bs. {ingresosOrdenes.toFixed(2)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 sm:p-5 bg-blue-50 rounded-xl border border-blue-100">
                <div className="flex items-center gap-3 text-blue-900">
                  <span className="material-symbols-outlined shrink-0">point_of_sale</span>
                  <span className="font-black uppercase tracking-wider text-xs sm:text-sm">
                    Ingresos por Ventas Directas (Caja POS)
                  </span>
                </div>
                <span className="text-lg sm:text-2xl font-mono font-black text-blue-700 self-end sm:self-auto">
                  +Bs. {ingresosPOS.toFixed(2)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 sm:p-5 bg-amber-50 rounded-xl border border-amber-100">
                <div className="flex items-center gap-3 text-amber-900">
                  <span className="material-symbols-outlined shrink-0">inventory_2</span>
                  <span className="font-black uppercase tracking-wider text-xs sm:text-sm">
                    Costo de Compra de Repuestos Vendidos
                  </span>
                </div>
                <span className="text-lg sm:text-2xl font-mono font-black text-amber-800 self-end sm:self-auto">
                  -Bs. {costoRepuestos.toFixed(2)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 sm:p-5 bg-rose-50 rounded-xl border border-rose-100">
                <div className="flex items-center gap-3 text-rose-900">
                  <span className="material-symbols-outlined shrink-0">trending_down</span>
                  <span className="font-black uppercase tracking-wider text-xs sm:text-sm">
                    Egresos Operacionales (Gastos del Taller)
                  </span>
                </div>
                <span className="text-lg sm:text-2xl font-mono font-black text-rose-700 self-end sm:self-auto">
                  -Bs. {egresosOperativos.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="border-t-4 border-slate-900 pt-6 sm:pt-8 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 sm:gap-4">
              <div>
                <p className="text-xs sm:text-sm font-black text-on-surface-variant uppercase tracking-widest">
                  {isLoss ? 'Pérdida Neta del Periodo' : 'Ganancia Neta Real del Periodo'}
                </p>
                <p className="text-xs text-outline mt-1 font-medium">
                  Facturación Bruta: Bs. {facturacionBruta.toFixed(2)}
                </p>
              </div>
              <span
                className={`text-3xl sm:text-5xl font-black font-mono tracking-tighter ${
                  isLoss ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {isLoss ? '' : '+'}Bs. {totalBeneficio.toFixed(2)}
              </span>
            </div>
          </>
        )}
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          body * { visibility: hidden; }
          main { margin:0; padding:0; }
          .max-w-4xl { max-w: 100% !important; }
          .p-8 { padding: 0 !important; }
          .bg-surface-container-lowest { display: block; visibility: visible; position: absolute; left: 0; top: 0; width: 100%; border:none; box-shadow:none; }
          .bg-surface-container-lowest * { visibility: visible; }
        }
      `
        }}
      />
    </div>
  )
}

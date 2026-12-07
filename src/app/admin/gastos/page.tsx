'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidDecimalKeys,
  getTodayISO,
  sanitizeDecimal,
  sanitizeGeneralText,
  validateCurrency,
  validateDate,
  validateRequiredText,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export default function GastosPage() {
  const [gastos, setGastos] = useState<any[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [loading, setLoading] = useState(true)

  const todayISO = getTodayISO()

  const [form, setForm] = useState({
    concepto: '',
    detalles: '',
    monto: '',
    fecha_gasto: ''
  })
  const [touched, setTouched] = useState({
    concepto: false,
    monto: false,
    fecha_gasto: false,
    detalles: false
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
    const { data } = await supabase.from('gastos').select('*, talleres(nombre)').order('fecha_gasto', { ascending: false })
    if (data) setGastos(data)
    setLoading(false)
  }

  // Validaciones secuenciales en tiempo real
  const tallerCheck = validateSelect(tallerId, 'una franquicia')
  const conceptoLocked = !tallerCheck.valid
  const conceptoCheck = validateSelect(form.concepto, 'una categoría de egreso')

  const montoLocked = conceptoLocked || !conceptoCheck.valid
  const montoCheck = validateCurrency(form.monto, 'El monto a restar', false)

  const fechaLocked = montoLocked || !montoCheck.valid
  const fechaCheck = validateDate(form.fecha_gasto, {
    label: 'La fecha de facturación',
    min: '2020-01-01',
    allowFuture: false
  })

  const detallesLocked = fechaLocked || !fechaCheck.valid
  const detallesCheck = validateRequiredText(form.detalles, 'Las anotaciones del gasto', 3, true)

  const canSubmit =
    tallerCheck.valid &&
    conceptoCheck.valid &&
    montoCheck.valid &&
    fechaCheck.valid &&
    detallesCheck.valid &&
    !loading

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ concepto: true, monto: true, fecha_gasto: true, detalles: true })
    if (!tallerId) return Swal.fire('Error', 'No hay sede seleccionada o asignada.', 'error')
    if (!canSubmit) return

    setLoading(true)
    const { error } = await supabase.from('gastos').insert({
      taller_id: tallerId,
      concepto: form.concepto,
      detalles: form.detalles.trim(),
      monto: parseFloat(form.monto),
      fecha_gasto: form.fecha_gasto
    })

    if (error) {
      Swal.fire('Rechazado', error.message, 'error')
    } else {
      setForm({ concepto: '', detalles: '', monto: '', fecha_gasto: '' })
      setTouched({ concepto: false, monto: false, fecha_gasto: false, detalles: false })
      fetchGastos()
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Gasto sumado al balance.', showConfirmButton: false, timer: 2000 })
    }
    setLoading(false)
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
          <span className="material-symbols-outlined text-2xl sm:text-4xl text-error">trending_down</span> Carga de Egresos
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant font-medium">Registra los pagos fijos, herramientas y suministros operativos del Taller paso a paso.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        <div className="lg:col-span-1">
           <form onSubmit={handleSubmit} noValidate className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm space-y-4">
              <h2 className="font-black text-lg text-on-surface pb-2 border-b border-outline-variant/10">Declarar Factura / Recibo</h2>
              
              {rol === 'admin' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Franquicia que Gasta *</label>
                  <select
                    value={tallerId}
                    onChange={e => setTallerId(e.target.value)}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                      { touched: true, hasValue: tallerId.length > 0, valid: tallerCheck.valid }
                    )}
                  >
                    {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">1. Categoría de Egreso *</label>
                <select
                  disabled={conceptoLocked}
                  value={form.concepto}
                  onChange={e => {
                    setForm({ ...form, concepto: e.target.value })
                    setTouched(prev => ({ ...prev, concepto: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold text-on-surface outline-none transition-all',
                    { locked: conceptoLocked, touched: touched.concepto, hasValue: form.concepto.length > 0, valid: conceptoCheck.valid }
                  )}
                >
                  <option value="">-- Selecciona una categoría --</option>
                  <option value="Luz">Servicio: Luz / Energía</option>
                  <option value="Agua">Servicio: Agua</option>
                  <option value="Internet">Internet y Telefonía</option>
                  <option value="Alquiler">Suelo / Alquiler</option>
                  <option value="Herramientas">Ferretería / Herramientas</option>
                  <option value="Otros">Varios / Caja Chica</option>
                </select>
                <FieldFeedback
                  locked={conceptoLocked}
                  lockedBy="Franquicia"
                  touched={touched.concepto}
                  hasValue={form.concepto.length > 0}
                  valid={conceptoCheck.valid}
                  error={conceptoCheck.error}
                  validText="Categoría seleccionada"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">2. Monto a Restar (Bs. - Solo Números) *</label>
                <input
                  required
                  min="0.01"
                  step="0.01"
                  type="number"
                  inputMode="decimal"
                  disabled={montoLocked}
                  onKeyDown={blockInvalidDecimalKeys}
                  value={form.monto}
                  onChange={e => {
                    setForm({ ...form, monto: sanitizeDecimal(e.target.value) })
                    setTouched(prev => ({ ...prev, monto: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-lg font-mono text-error font-black outline-none transition-all',
                    { locked: montoLocked, touched: touched.monto, hasValue: form.monto.length > 0, valid: montoCheck.valid }
                  )}
                  placeholder="Ej: 45.50"
                />
                <FieldFeedback
                  locked={montoLocked}
                  lockedBy="Categoría de Egreso"
                  touched={touched.monto}
                  hasValue={form.monto.length > 0}
                  valid={montoCheck.valid}
                  error={montoCheck.error}
                  validText="Importe válido"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">3. Fecha de Facturación (Fecha Real) *</label>
                <input
                  required
                  type="date"
                  min="2020-01-01"
                  max={todayISO}
                  disabled={fechaLocked}
                  value={form.fecha_gasto}
                  onChange={e => {
                    setForm({ ...form, fecha_gasto: e.target.value })
                    setTouched(prev => ({ ...prev, fecha_gasto: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                    { locked: fechaLocked, touched: touched.fecha_gasto, hasValue: form.fecha_gasto.length > 0, valid: fechaCheck.valid }
                  )}
                />
                <FieldFeedback
                  locked={fechaLocked}
                  lockedBy="Monto a Restar (Bs.)"
                  touched={touched.fecha_gasto}
                  hasValue={form.fecha_gasto.length > 0}
                  valid={fechaCheck.valid}
                  error={fechaCheck.error}
                  validText="Fecha de facturación válida"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">4. Anotaciones / Concepto *</label>
                <textarea
                  rows={2}
                  required
                  disabled={detallesLocked}
                  value={form.detalles}
                  onChange={e => {
                    setForm({ ...form, detalles: sanitizeGeneralText(e.target.value, 250) })
                    setTouched(prev => ({ ...prev, detalles: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { locked: detallesLocked, touched: touched.detalles, hasValue: form.detalles.length > 0, valid: detallesCheck.valid }
                  )}
                  placeholder="Razón o número de factura del gasto..."
                ></textarea>
                <FieldFeedback
                  locked={detallesLocked}
                  lockedBy="Fecha de Facturación"
                  touched={touched.detalles}
                  hasValue={form.detalles.length > 0}
                  valid={detallesCheck.valid}
                  error={detallesCheck.error}
                  validText="Anotación válida"
                />
              </div>

              <button
                disabled={!canSubmit}
                type="submit"
                className="w-full py-3 bg-error text-white font-black tracking-tight rounded-xl active:scale-95 transition-all flex items-center justify-center gap-2 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-sm">payments</span> Descontar Dinero
              </button>
           </form>
        </div>

        <div className="lg:col-span-2 space-y-4">
           {loading ? <div className="text-center p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div> : (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-surface-container-high border-b border-outline-variant/10">
                     <tr>
                       <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Info Gasto</th>
                       {rol === 'admin' && <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Sede</th>}
                       <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant whitespace-nowrap">Monto Extraído</th>
                       <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant hidden md:table-cell">Fecha Registro</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                     {gastos.length === 0 ? (
                       <tr><td colSpan={4} className="p-8 text-center text-sm font-medium text-outline">Sin egresos declarados recientemente.</td></tr>
                     ) : gastos.map(g => (
                       <tr key={g.id} className="hover:bg-surface-container-low transition-colors">
                          <td className="px-4 sm:px-6 py-4">
                            <span className="text-sm font-bold text-on-surface">{g.concepto}</span>
                            <p className="text-[10px] text-on-surface-variant font-medium mt-1 uppercase max-w-[200px] truncate">{g.detalles || 'Sin detalles'}</p>
                            <span className="block md:hidden font-mono text-[10px] text-outline mt-1">{g.fecha_gasto}</span>
                          </td>
                          {rol === 'admin' && <td className="px-4 sm:px-6 py-4 text-xs font-bold text-slate-600">{g.talleres?.nombre}</td>}
                          <td className="px-4 sm:px-6 py-4 text-error font-black font-mono whitespace-nowrap">-Bs. {Number(g.monto).toFixed(2)}</td>
                          <td className="px-4 sm:px-6 py-4 text-xs text-on-surface-variant hidden md:table-cell font-mono whitespace-nowrap">{g.fecha_gasto}</td>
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

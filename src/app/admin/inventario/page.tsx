'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidDecimalKeys,
  blockInvalidIntegerKeys,
  sanitizeDecimal,
  sanitizeGeneralText,
  sanitizeInteger,
  validateCurrency,
  validatePositiveInt,
  validateRequiredText,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export default function InventarioPage() {
  const [piezas, setPiezas] = useState<any[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [loading, setLoading] = useState(true)

  const [form, setForm] = useState({
    nombre_pieza: '',
    cantidad_stock: '',
    precio_venta: ''
  })
  const [touched, setTouched] = useState({
    nombre_pieza: false,
    cantidad_stock: false,
    precio_venta: false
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
       let initialTallerId = null
       if (p.rol === 'admin') {
         const { data: t } = await supabase.from('talleres').select('id, nombre')
         if (t) setTalleres(t)
         if (t && t.length > 0) {
           setTallerId(t[0].id)
           initialTallerId = t[0].id
         }
       } else {
         setTallerId(p.taller_id)
         initialTallerId = p.taller_id
       }
       
       if (initialTallerId) {
         fetchInventario(initialTallerId)
       } else {
         setLoading(false)
       }
    } else {
       setLoading(false)
    }
  }

  const fetchInventario = async (targetTaller: string) => {
    if (!targetTaller) return
    const { data } = await supabase.from('inventario').select('*, talleres(nombre)').eq('taller_id', targetTaller).order('created_at', { ascending: false })
    if (data) setPiezas(data)
    setLoading(false)
  }

  useEffect(() => {
    if (rol === 'admin' && tallerId) {
       setLoading(true)
       fetchInventario(tallerId)
    }
  }, [tallerId])

  // Cadena de validaciones en tiempo real
  const tallerCheck = validateSelect(tallerId, 'un taller destino')
  const nombreLocked = !tallerCheck.valid
  const nombreCheck = validateRequiredText(form.nombre_pieza, 'El nombre de la pieza', 3, true)

  const stockLocked = nombreLocked || !nombreCheck.valid
  const stockCheck = validatePositiveInt(form.cantidad_stock, 'Las unidades', 1, 999999)

  const precioLocked = stockLocked || !stockCheck.valid
  const precioCheck = validateCurrency(form.precio_venta, 'El precio de venta', false)

  const canSubmit = tallerCheck.valid && nombreCheck.valid && stockCheck.valid && precioCheck.valid && !loading

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ nombre_pieza: true, cantidad_stock: true, precio_venta: true })
    if (!tallerId) return Swal.fire('Error', 'No hay sede seleccionada o asignada.', 'error')
    if (!canSubmit) return

    setLoading(true)
    const { error } = await supabase.from('inventario').insert({
      taller_id: tallerId,
      nombre_pieza: form.nombre_pieza.trim(),
      cantidad_stock: parseInt(form.cantidad_stock, 10),
      precio_venta: parseFloat(form.precio_venta)
    })

    if (error) {
      Swal.fire('Rechazado', error.message, 'error')
    } else {
      setForm({ nombre_pieza: '', cantidad_stock: '', precio_venta: '' })
      setTouched({ nombre_pieza: false, cantidad_stock: false, precio_venta: false })
      fetchInventario(tallerId)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Autoparte registrada en stock.', showConfirmButton: false, timer: 2000 })
    }
    setLoading(false)
  }

  const handleDelete = async (id: string) => {
    Swal.fire({
      title: '¿Eliminar autoparte del inventario visual?',
      text: "Esta acción no afectará el historial de ventas pasadas.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await supabase.from('inventario').delete().eq('id', id)
        fetchInventario(tallerId)
        Swal.fire('Eliminado', 'La pieza ha sido removida del stock disponible.', 'success')
      }
    })
  }

  return (
    <div className="p-8 max-w-6xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-blue-600">inventory_2</span> Bodega de Refacciones
        </h1>
        <p className="text-on-surface-variant font-medium">Control de stock inteligente con validación en tiempo real. Se descontará automáticamente al facturar.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Formulario Lateral */}
        <div className="xl:col-span-1">
           <form onSubmit={handleSubmit} noValidate className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm space-y-4 sticky top-24">
              <h2 className="font-black text-lg text-on-surface pb-2 border-b border-outline-variant/10 flex items-center gap-2">
                 <span className="material-symbols-outlined text-tertiary-fixed-dim">add_box</span> Añadir Refacción
              </h2>
              
              {rol === 'admin' && (
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">Taller / Sucursal Destino *</label>
                  <select
                    value={tallerId}
                    onChange={e => setTallerId(e.target.value)}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-blue-800 font-bold outline-none transition-all',
                      { touched: true, hasValue: tallerId.length > 0, valid: tallerCheck.valid }
                    )}
                  >
                    {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">1. Nombre de Pieza *</label>
                <input
                  required
                  type="text"
                  disabled={nombreLocked}
                  value={form.nombre_pieza}
                  onChange={e => {
                    setForm({ ...form, nombre_pieza: sanitizeGeneralText(e.target.value) })
                    setTouched(prev => ({ ...prev, nombre_pieza: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold text-on-surface outline-none transition-all',
                    { locked: nombreLocked, touched: touched.nombre_pieza, hasValue: form.nombre_pieza.length > 0, valid: nombreCheck.valid }
                  )}
                  placeholder="Ej: Bujía Bosch Iridium"
                />
                <FieldFeedback
                  locked={nombreLocked}
                  lockedBy="Taller Destino"
                  touched={touched.nombre_pieza}
                  hasValue={form.nombre_pieza.length > 0}
                  valid={nombreCheck.valid}
                  error={nombreCheck.error}
                  validText="Nombre de pieza válido"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div>
                   <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">2. Unidades (Entero) *</label>
                   <input
                     required
                     min="1"
                     step="1"
                     type="number"
                     inputMode="numeric"
                     disabled={stockLocked}
                     onKeyDown={blockInvalidIntegerKeys}
                     value={form.cantidad_stock}
                     onChange={e => {
                       setForm({ ...form, cantidad_stock: sanitizeInteger(e.target.value, 6) })
                       setTouched(prev => ({ ...prev, cantidad_stock: true }))
                     }}
                     className={getFieldClass(
                       'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-lg font-mono font-black outline-none transition-all',
                       { locked: stockLocked, touched: touched.cantidad_stock, hasValue: form.cantidad_stock.length > 0, valid: stockCheck.valid }
                     )}
                     placeholder="Ej: 50"
                   />
                   <FieldFeedback
                     locked={stockLocked}
                     lockedBy="Nombre de Pieza"
                     touched={touched.cantidad_stock}
                     hasValue={form.cantidad_stock.length > 0}
                     valid={stockCheck.valid}
                     error={stockCheck.error}
                     validText="Stock válido"
                   />
                 </div>
                 <div>
                   <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1 block">3. A la Venta ($) *</label>
                   <input
                     required
                     min="0.01"
                     step="0.01"
                     type="number"
                     inputMode="decimal"
                     disabled={precioLocked}
                     onKeyDown={blockInvalidDecimalKeys}
                     value={form.precio_venta}
                     onChange={e => {
                       setForm({ ...form, precio_venta: sanitizeDecimal(e.target.value) })
                       setTouched(prev => ({ ...prev, precio_venta: true }))
                     }}
                     className={getFieldClass(
                       'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-lg font-mono text-green-700 font-black outline-none transition-all',
                       { locked: precioLocked, touched: touched.precio_venta, hasValue: form.precio_venta.length > 0, valid: precioCheck.valid }
                     )}
                     placeholder="Ej: 12.50"
                   />
                   <FieldFeedback
                     locked={precioLocked}
                     lockedBy="Unidades"
                     touched={touched.precio_venta}
                     hasValue={form.precio_venta.length > 0}
                     valid={precioCheck.valid}
                     error={precioCheck.error}
                     validText="Precio válido"
                   />
                 </div>
              </div>

              <button
                disabled={!canSubmit}
                type="submit"
                className="w-full py-3 bg-primary text-on-primary font-black tracking-tight rounded-xl active:scale-95 transition-all flex items-center justify-center gap-2 hover:bg-on-primary-fixed-variant mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-sm">inventory</span> Ingresar al Stock
              </button>
           </form>
        </div>

        {/* Tabla Central */}
        <div className="xl:col-span-2 space-y-4">
           {loading ? <div className="text-center p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div> : (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-surface-container-high border-b border-outline-variant/10">
                     <tr>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Producto / Refacción</th>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-center">Unidades</th>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Precio P.V.P</th>
                       <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Controles</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                     {piezas.length === 0 ? (
                       <tr><td colSpan={4} className="p-8 text-center text-sm font-medium text-outline">Este taller no tiene elementos registrados en bóveda.</td></tr>
                     ) : piezas.map(p => (
                       <tr key={p.id} className="hover:bg-surface-container-low transition-colors group">
                          <td className="px-6 py-4">
                            <span className="text-sm font-bold text-on-surface">{p.nombre_pieza}</span>
                            <p className="text-[9px] text-on-surface-variant font-mono mt-1 uppercase">ID: {p.id.split('-')[0]}</p>
                          </td>
                          <td className="px-6 py-4 text-center">
                             <div className={`inline-flex items-center justify-center px-3 py-1 rounded-full font-mono text-xs font-black ${p.cantidad_stock <= 5 ? 'bg-error-container text-error' : 'bg-surface-container-highest text-on-surface'}`}>
                                {p.cantidad_stock}
                             </div>
                          </td>
                          <td className="px-6 py-4 text-green-700 font-black font-mono text-right">${Number(p.precio_venta).toFixed(2)}</td>
                          <td className="px-6 py-4 text-right">
                            <button onClick={()=>handleDelete(p.id)} className="text-error opacity-0 group-hover:opacity-100 transition-opacity hover:text-error-container">
                               <span className="material-symbols-outlined text-sm">delete</span>
                            </button>
                          </td>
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

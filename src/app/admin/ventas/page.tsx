'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidIntegerKeys,
  sanitizeGeneralText,
  sanitizeNitCi,
  sanitizePersonName,
  validateNitCi,
  validatePersonName,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export default function POSVentasPage() {
  const [rol, setRol] = useState('')
  const [tallerId, setTallerId] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])
  
  const [inventario, setInventario] = useState<any[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [cart, setCart] = useState<any[]>([])
  
  const [cliente, setCliente] = useState('')
  const [identificacion, setIdentificacion] = useState('')
  const [metodoPago, setMetodoPago] = useState('')
  const [touched, setTouched] = useState({
    cliente: false,
    identificacion: false,
    metodoPago: false
  })
  const [loading, setLoading] = useState(true)
  const [procesando, setProcesando] = useState(false)

  // Variables de Caja
  const totalCart = cart.reduce((acc, curr) => acc + (curr.precio_venta * curr.qty), 0)

  // Cadena de validación secuencial en tiempo real
  const cartEmpty = cart.length === 0
  const clienteLocked = cartEmpty
  const clienteCheck = validatePersonName(cliente, 'El nombre del comprador')

  const nitLocked = clienteLocked || !clienteCheck.valid
  const nitCheck = validateNitCi(identificacion)

  const pagoLocked = nitLocked || !nitCheck.valid
  const pagoCheck = validateSelect(metodoPago, 'un método de pago')

  const canCheckout = !cartEmpty && clienteCheck.valid && nitCheck.valid && pagoCheck.valid && !procesando

  const inventarioFiltrado = inventario.filter(inv =>
    inv.nombre_pieza?.toLowerCase().includes(busqueda.trim().toLowerCase())
  )

  useEffect(() => {
    fetchInit()
  }, [])

  useEffect(() => {
    if (tallerId) loadInventario()
  }, [tallerId])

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

  const loadInventario = async () => {
    setLoading(true)
    const { data } = await supabase.from('inventario').select('*').eq('taller_id', tallerId).order('nombre_pieza', { ascending: true })
    if (data) setInventario(data)
    setLoading(false)
  }

  const addToCart = (item: any) => {
    if (item.cantidad_stock <= 0) return Swal.fire('Agotado', 'No hay unidades de este producto.', 'error')
    
    setCart(prev => {
        const idx = prev.findIndex(x => x.id === item.id)
        if (idx !== -1) {
            if (prev[idx].qty >= item.cantidad_stock) {
                Swal.fire({ toast: true, position: 'top-end', icon: 'warning', title: 'Límite de stock alcanzado', showConfirmButton: false, timer: 2000 })
                return prev
            }
            const nf = [...prev]
            nf[idx].qty += 1
            return nf
        }
        return [...prev, { ...item, qty: 1 }]
    })
  }

  const removeQty = (item_id: string) => {
      setCart(prev => {
          const idx = prev.findIndex(x => x.id === item_id)
          if (idx !== -1) {
             const nf = [...prev]
             if (nf[idx].qty > 1) {
                 nf[idx].qty -= 1
                 return nf
             } else {
                 return prev.filter(x => x.id !== item_id)
             }
          }
          return prev
      })
  }

  const handleCobrar = async () => {
      setTouched({ cliente: true, identificacion: true, metodoPago: true })
      if (cart.length === 0) return Swal.fire('Carrito Vacío', 'Agrega productos primero.', 'info')
      if (!canCheckout) return

      setProcesando(true)
      
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
          setProcesando(false)
          return
      }
      
      // 1. Insertar Venta Directa
      const { data: venta, error: ventaErr } = await supabase.from('ventas_directas').insert({
          taller_id: tallerId,
          creado_por: user.id,
          cliente_nombre: cliente.trim(),
          identificacion: identificacion === '0' ? 'S/N' : identificacion.trim(),
          total: totalCart,
          metodo_pago: metodoPago
      }).select().single()

      if (ventaErr) {
          setProcesando(false)
          return Swal.fire('Error al crear venta', ventaErr.message, 'error')
      }

      // 2. Insertar Items (El trigger reducirá stock)
      const payloadItems = cart.map(c => ({
          venta_id: venta.id,
          inventario_id: c.id,
          descripcion: c.nombre_pieza,
          cantidad: c.qty,
          precio_unitario: c.precio_venta,
          subtotal: c.qty * c.precio_venta
      }))

      const { error: itemsErr } = await supabase.from('ventas_items').insert(payloadItems)
      
      setProcesando(false)

      if (itemsErr) {
          Swal.fire('Error insertando ítems', itemsErr.message, 'error')
      } else {
          Swal.fire('¡Venta Exitosa!', 'El inventario ha sido descontado.', 'success').then(() => {
              setCart([])
              setCliente('')
              setIdentificacion('')
              setMetodoPago('')
              setTouched({ cliente: false, identificacion: false, metodoPago: false })
              loadInventario()
          })
      }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full h-full flex flex-col">
       <div className="mb-6 flex flex-col md:flex-row items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
              <span className="material-symbols-outlined text-4xl text-primary">point_of_sale</span> Punto de Venta
            </h1>
            <p className="text-on-surface-variant font-medium">Venta directa de mostrador con validación fiscal en tiempo real.</p>
          </div>
          {rol === 'admin' && (
             <div className="w-full md:w-64">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Franquicia que vende</label>
                <select value={tallerId} onChange={e=>setTallerId(e.target.value)} className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm text-primary font-bold">
                  {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
             </div>
          )}
       </div>

       <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1">
          {/* Lado Izquierdo: Productos */}
          <div className="lg:col-span-8 flex flex-col bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm overflow-hidden p-6">
             <div className="flex items-center gap-2 mb-4 border-b border-outline-variant/10 pb-4">
                <span className="material-symbols-outlined text-outline">search</span>
                <input
                  type="text"
                  value={busqueda}
                  onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
                  placeholder="Escanea código de barras o busca pieza por nombre..."
                  className="w-full bg-transparent border-none focus:ring-0 outline-none text-xl font-bold placeholder:text-outline-variant"
                />
             </div>

             {loading ? <div className="text-center py-20"><span className="material-symbols-outlined animate-spin text-4xl">sync</span></div> : (
                 <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 overflow-y-auto max-h-[60vh] pr-2 custom-scrollbar">
                     {inventarioFiltrado.map(inv => (
                         <button 
                            key={inv.id} 
                            disabled={inv.cantidad_stock <= 0}
                            onClick={() => addToCart(inv)}
                            className="bg-surface-container hover:bg-surface-container-high transition-transform hover:scale-105 active:scale-95 disabled:opacity-40 disabled:grayscale disabled:hover:scale-100 rounded-xl p-4 text-left border border-outline-variant/20 flex flex-col justify-between aspect-square"
                         >
                            <h3 className="font-bold text-sm leading-tight text-on-surface line-clamp-3">{inv.nombre_pieza}</h3>
                            <div className="mt-4">
                                <span className="block text-xs font-black uppercase tracking-widest text-on-surface-variant mb-1">STK: {inv.cantidad_stock}</span>
                                <span className="block text-xl font-mono font-black text-green-700">${Number(inv.precio_venta).toFixed(2)}</span>
                            </div>
                         </button>
                     ))}
                     {inventarioFiltrado.length === 0 && <p className="col-span-full text-center text-outline font-bold py-10">No hay mercadería coincidente en el inventario.</p>}
                 </div>
             )}
          </div>

          {/* Lado Derecho: Carrito y Checkout */}
          <div className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant/10 rounded-2xl shadow-sm flex flex-col max-h-[82vh]">
              <div className="p-4 bg-surface-container-high rounded-t-2xl border-b border-outline-variant/10">
                 <h2 className="font-black text-lg text-on-surface flex items-center gap-2"><span className="material-symbols-outlined text-sm">shopping_cart</span> Ticket Actual</h2>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
                  {cart.length === 0 ? (
                      <p className="text-center text-sm text-outline-variant font-bold max-w-[220px] mx-auto mt-12">1. Agrega un producto al carrito para habilitar los datos de facturación.</p>
                  ) : cart.map((c, idx) => (
                      <div key={idx} className="flex justify-between items-center bg-surface-container p-3 rounded-lg">
                          <div className="flex-1">
                              <p className="text-xs font-bold text-on-surface leading-tight line-clamp-1">{c.nombre_pieza}</p>
                              <p className="text-[10px] font-mono text-outline font-black">${c.precio_venta} c/u</p>
                          </div>
                          <div className="flex items-center gap-3">
                              <button onClick={() => removeQty(c.id)} className="w-6 h-6 rounded bg-surface-container-highest text-on-surface-variant hover:text-error flex items-center justify-center font-bold font-mono">-</button>
                              <span className="font-black text-sm">{c.qty}</span>
                              <button onClick={() => addToCart(c)} className="w-6 h-6 rounded bg-primary text-on-primary flex items-center justify-center font-bold font-mono">+</button>
                          </div>
                          <div className="w-16 text-right font-mono font-black text-green-700 text-sm ml-2">
                             ${(c.precio_venta * c.qty).toFixed(2)}
                          </div>
                      </div>
                  ))}
              </div>

              <div className="p-5 bg-surface-container border-t border-outline-variant/10 rounded-b-2xl space-y-3">
                  <div className="space-y-3 pb-3 border-b border-outline-variant/10">
                     <div>
                       <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Comprador (Solo Letras) *</label>
                       <input
                         required
                         type="text"
                         disabled={clienteLocked}
                         value={cliente}
                         onChange={e => {
                           setCliente(sanitizePersonName(e.target.value))
                           setTouched(prev => ({ ...prev, cliente: true }))
                         }}
                         placeholder="Ej: María López"
                         className={getFieldClass(
                           'w-full text-xs font-bold bg-surface-container-low rounded-md p-2.5 outline-none transition-all',
                           { locked: clienteLocked, touched: touched.cliente, hasValue: cliente.length > 0, valid: clienteCheck.valid }
                         )}
                       />
                       <FieldFeedback
                         locked={clienteLocked}
                         lockedBy="Productos en el carrito"
                         touched={touched.cliente}
                         hasValue={cliente.length > 0}
                         valid={clienteCheck.valid}
                         error={clienteCheck.error}
                         validText="Comprador válido"
                       />
                     </div>

                     <div className="grid grid-cols-1 gap-3">
                        <div>
                          <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">NIT / CI (Solo Números, 0 = S/N) *</label>
                          <input
                            required
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1"
                            disabled={nitLocked}
                            onKeyDown={blockInvalidIntegerKeys}
                            value={identificacion}
                            onChange={e => {
                              setIdentificacion(sanitizeNitCi(e.target.value))
                              setTouched(prev => ({ ...prev, identificacion: true }))
                            }}
                            placeholder="Ej: 7654321 o 0"
                            className={getFieldClass(
                              'w-full text-xs font-mono font-bold bg-surface-container-low rounded-md p-2.5 outline-none transition-all',
                              { locked: nitLocked, touched: touched.identificacion, hasValue: identificacion.length > 0, valid: nitCheck.valid }
                            )}
                          />
                          <FieldFeedback
                            locked={nitLocked}
                            lockedBy="Comprador"
                            touched={touched.identificacion}
                            hasValue={identificacion.length > 0}
                            valid={nitCheck.valid}
                            error={nitCheck.error}
                            validText="NIT / CI válido"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Método de Pago *</label>
                          <select
                            disabled={pagoLocked}
                            value={metodoPago}
                            onChange={e => {
                              setMetodoPago(e.target.value)
                              setTouched(prev => ({ ...prev, metodoPago: true }))
                            }}
                            className={getFieldClass(
                              'w-full text-xs font-bold bg-surface-container-low rounded-md p-2.5 outline-none transition-all',
                              { locked: pagoLocked, touched: touched.metodoPago, hasValue: metodoPago.length > 0, valid: pagoCheck.valid }
                            )}
                          >
                             <option value="">-- Seleccionar pago --</option>
                             <option value="efectivo">Efectivo 💵</option>
                             <option value="tarjeta">Tarjeta 💳</option>
                             <option value="qr">Válido QR 📱</option>
                          </select>
                          <FieldFeedback
                            locked={pagoLocked}
                            lockedBy="NIT / CI"
                            touched={touched.metodoPago}
                            hasValue={metodoPago.length > 0}
                            valid={pagoCheck.valid}
                            error={pagoCheck.error}
                            validText="Método seleccionado"
                          />
                        </div>
                     </div>
                  </div>
                  
                  <div className="flex justify-between items-end">
                      <span className="text-xs uppercase font-black tracking-widest text-on-surface-variant">Total a Cobrar</span>
                      <span className="text-3xl font-mono font-black text-primary">${totalCart.toFixed(2)}</span>
                  </div>
                  
                  <button
                    onClick={handleCobrar}
                    disabled={!canCheckout}
                    className="w-full py-3.5 bg-primary text-on-primary rounded-xl font-black text-lg active:scale-95 transition-transform flex justify-center gap-2 items-center disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 mt-1 shadow-xl shadow-primary/20"
                  >
                      {procesando ? <span className="material-symbols-outlined animate-spin shadow-none">sync</span> : <span className="material-symbols-outlined shadow-none">done_all</span>}
                      {procesando ? 'FACTURANDO...' : 'COBRAR'}
                  </button>
              </div>
          </div>
       </div>
       <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 20px; }
      `}} />
    </div>
  )
}

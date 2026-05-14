'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { motion } from 'framer-motion'

export default function DetalleOrdenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [orden, setOrden] = useState<any>(null)
  const [repuestos, setRepuestos] = useState<any[]>([])
  const [inventario, setInventario] = useState<any[]>([])
  
  const [loading, setLoading] = useState(true)
  
  // Custom part form
  const [customDesc, setCustomDesc] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [customQty, setCustomQty] = useState('1')
  
  // Mano de obra form
  const [manoObra, setManoObra] = useState('')

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    const { data: ord } = await supabase.from('ordenes_trabajo').select('*, evidencias(*)').eq('id', id).single()
    if (ord) setOrden(ord)
    
    if (ord) {
      setManoObra(ord.mano_obra_costo.toString())
      const { data: rep } = await supabase.from('repuestos').select('*').eq('orden_id', id)
      if (rep) setRepuestos(rep)
      
      const { data: inv } = await supabase.from('inventario').select('*').eq('taller_id', ord.taller_id)
      if (inv) setInventario(inv)
    }

    setLoading(false)
  }

  const handleUpdateEstado = async (nuevoEstado: string) => {
    await supabase.from('ordenes_trabajo').update({ estado: nuevoEstado }).eq('id', id)
    fetchData()
  }

  const handleCancelOrder = async () => {
    const { value: motivo } = await Swal.fire({
      title: 'Cancelar Orden',
      input: 'textarea',
      inputLabel: 'Motivo de Cancelación',
      inputPlaceholder: 'El cliente no aprobó el presupuesto...',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, Cancelar',
      inputValidator: (value) => {
        if (!value) return 'Debes escribir el motivo.'
      }
    })

    if (motivo) {
      await supabase.from('ordenes_trabajo').update({ estado: 'cancelado', motivo_cancelacion: motivo }).eq('id', id)
      fetchData()
      Swal.fire('Cancelado', 'La orden fue dada de baja y el motivo registrado.', 'success')
    }
  }

  const handleUpdateManoObra = async () => {
    const val = parseFloat(manoObra)
    if (isNaN(val)) return
    await supabase.from('ordenes_trabajo').update({ mano_obra_costo: val }).eq('id', id)
    calcularTotalBackend()
  }

  const handleAddRepuestoLibre = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customDesc || !customPrice) return
    await supabase.from('repuestos').insert({
      orden_id: id,
      descripcion: customDesc,
      precio: parseFloat(customPrice),
      cantidad: parseFloat(customQty)
    })
    setCustomDesc('')
    setCustomPrice('')
    setCustomQty('1')
    calcularTotalBackend()
  }

  const handleAddRepuestoInventario = async (invItem: any) => {
    if (invItem.cantidad_stock <= 0) {
      Swal.fire('Sin Stock', 'Esta pieza se agotó en el inventario.', 'error')
      return
    }
    
    // Check if already in order
    const existe = repuestos.find(r => r.inventario_id === invItem.id)
    if (existe) {
      await supabase.from('repuestos').update({ cantidad: existe.cantidad + 1 }).eq('id', existe.id)
    } else {
      await supabase.from('repuestos').insert({
        orden_id: id,
        inventario_id: invItem.id,
        descripcion: invItem.nombre_pieza,
        precio: invItem.precio_venta,
        cantidad: 1
      })
    }
    calcularTotalBackend()
  }

  const removeRepuesto = async (rep_id: string) => {
    await supabase.from('repuestos').delete().eq('id', rep_id)
    calcularTotalBackend()
  }

  const calcularTotalBackend = async () => {
    // Al añadir repuestos, un trigger pudo haber actuado o simplemente recargamos todo limpio
    const { data: rep } = await supabase.from('repuestos').select('*').eq('orden_id', id)
    if (rep) {
       const sumRepuestos = rep.reduce((acc, curr) => acc + (curr.precio * curr.cantidad), 0)
       const totalFinal = sumRepuestos + parseFloat(manoObra || '0')
       
       await supabase.from('ordenes_trabajo').update({ total_calculado: totalFinal }).eq('id', id)
       fetchData()
    }
  }

  const sendWhatsApp = () => {
    if (!orden) return
    const msj = `Hola ${orden.cliente_nombre}, tu vehículo patente ${orden.placa} ya está *LISTO* para ser recogido en el Taller.\nEl total presupuestado facturado es de: *$${orden.total_calculado.toFixed(2)}*.\n¡Te esperamos!`
    const phone = orden.cliente_tel.replace(/[^0-9]/g, '') // remove spaces from phone
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msj)}`, '_blank')
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl">sync</span></div>
  if (!orden) return <div className="p-8 font-bold text-error">Orden no hallada.</div>

  const isListo = orden.estado === 'listo'
  const isRevision = orden.estado === 'revision'
  const isReparando = orden.estado === 'reparacion'
  const isCancelado = orden.estado === 'cancelado'

  return (
    <div className="p-8 max-w-7xl mx-auto w-full">
      <Link href="/admin/ordenes" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-6 transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Volver al Kanban
      </Link>

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row gap-8 bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/10 shadow-sm mb-8">
        <div className="md:w-1/3">
           {orden.evidencias && orden.evidencias[0] ? (
              <img src={orden.evidencias[0].url_foto} alt="Evidencia Ingreso" className="w-full h-48 object-cover rounded-xl shadow-md border border-outline-variant/20" />
           ) : (
             <div className="w-full h-48 bg-surface-container rounded-xl flex items-center justify-center">
                <span className="material-symbols-outlined text-outline text-4xl">no_photography</span>
             </div>
           )}
        </div>
        <div className="md:w-2/3 flex flex-col justify-between">
           <div>
              <div className="flex justify-between items-start mb-2">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${isCancelado ? 'bg-error-container text-error border-error/20' : 'bg-secondary-container text-on-secondary-container border-secondary/10'}`}>
                  {orden.estado}
                </span>
                <span className="font-mono text-outline-variant text-[10px] uppercase font-bold">ID: {orden.id.split('-')[0]}</span>
              </div>
              <h1 className="text-4xl font-black tracking-tighter text-on-surface uppercase font-mono mb-2">{orden.placa}</h1>
              <p className="text-lg font-medium text-on-surface-variant flex items-center gap-2">
                <span className="material-symbols-outlined text-sm">person</span> {orden.cliente_nombre} / <span className="material-symbols-outlined text-sm">perm_phone_msg</span> {orden.cliente_tel}
              </p>
           </div>
           
           <div className="flex gap-4 border-t border-outline-variant/10 pt-4 mt-4">
             {isRevision && (
               <>
                 <button onClick={() => handleUpdateEstado('reparacion')} className="px-6 py-2 bg-primary text-on-primary rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2">
                   <span className="material-symbols-outlined text-sm">build</span> Pasar a Reparación
                 </button>
                 <button onClick={handleCancelOrder} className="px-6 py-2 bg-error/10 text-error hover:bg-error hover:text-white transition-colors rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 ml-auto">
                   <span className="material-symbols-outlined text-sm">cancel</span> Cancelar Orden
                 </button>
               </>
             )}
             {isReparando && (
               <button onClick={() => handleUpdateEstado('listo')} className="px-6 py-2 bg-green-600 text-white rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2">
                 <span className="material-symbols-outlined text-sm">check_circle</span> Marcar como Listo
               </button>
             )}
             {isListo && (
               <>
                 <button onClick={sendWhatsApp} className="px-6 py-2 bg-[#25D366] text-white rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 shadow-lg shadow-green-600/20 hover:scale-[1.02]">
                   <span className="material-symbols-outlined text-sm">chat</span> Notificar (WhatsApp)
                 </button>
                 <button onClick={() => handleUpdateEstado('entregado')} className="px-6 py-2 bg-surface-container-high text-on-surface-variant hover:text-on-surface border hover:border-outline rounded-lg font-black tracking-tight text-sm active:scale-95 flex items-center gap-2 ml-auto">
                   Finalizar / Entregado
                 </button>
               </>
             )}
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Lado A: Cotización y Piezas Agregadas */}
        <div className="space-y-6">
           <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm">
              <h3 className="text-2xl font-black text-on-surface flex items-center gap-2 mb-6">
                <span className="material-symbols-outlined text-primary-fixed-dim">receipt_long</span> Presupuesto Autorizado
              </h3>
              
              <div className="mb-6 border-b border-outline-variant/10 pb-6">
                 <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant block mb-2">Mano de Obra ($)</label>
                 <div className="flex gap-4">
                   <input type="number" step="0.01" value={manoObra} onChange={e=>setManoObra(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono"/>
                   <button onClick={handleUpdateManoObra} className="px-4 bg-tertiary text-on-tertiary rounded-lg font-black text-xs uppercase tracking-widest active:scale-95">Cobrar</button>
                 </div>
              </div>

              <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant mb-4">Repuestos / Insumos Utilizados</h4>
              {repuestos.length === 0 ? (
                <p className="text-sm text-outline border border-dashed border-outline-variant/30 rounded-lg p-4 text-center">Aún no hay repuestos cargados a esta orden.</p>
              ) : (
                <ul className="space-y-3 mb-6">
                  {repuestos.map(r => (
                    <li key={r.id} className="flex justify-between items-center bg-surface-container-low p-3 rounded-lg border border-outline-variant/10">
                      <div>
                        <p className="text-sm font-bold text-on-surface">{r.descripcion} <span className="text-xs text-on-surface-variant font-medium">x{r.cantidad}</span></p>
                        {r.inventario_id && <span className="text-[9px] uppercase tracking-widest text-primary-fixed-dim font-black">Stock Registrado</span>}
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-mono font-black text-on-surface">${(r.precio * r.cantidad).toFixed(2)}</span>
                        <button onClick={()=>removeRepuesto(r.id)} className="text-error hover:text-error-container transition-colors"><span className="material-symbols-outlined text-sm">delete</span></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="bg-primary/5 p-4 rounded-xl flex justify-between items-center border border-primary/10">
                <span className="font-black text-on-surface uppercase tracking-widest text-sm">Costo Total</span>
                <span className="text-3xl font-mono font-black text-primary">${orden.total_calculado.toFixed(2)}</span>
              </div>
           </div>
        </div>

         {/* Lado B: Agregar Piezas */}
         <div className="space-y-6">
            {isCancelado ? (
              <div className="bg-error-container text-error p-6 rounded-2xl border border-error/20 shadow-sm">
                <h3 className="text-lg font-black flex items-center gap-2 mb-2"><span className="material-symbols-outlined">block</span> Orden Cancelada</h3>
                <p className="text-sm font-medium">Motivo: {orden.motivo_cancelacion}</p>
              </div>
            ) : (
              <>
               {/* Inventario Rápido */}
               <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm">
                 <h3 className="text-lg font-black text-on-surface flex items-center gap-2 mb-4">
                    <span className="material-symbols-outlined text-tertiary-fixed-dim">inventory</span> Autopartes en Stock
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium mb-4">Selecciona piezas disponibles localmente. Se descontarán de inventario por trigger de Base de Datos.</p>
                  
                  {inventario.length === 0 ? (
                    <p className="text-sm text-outline border border-dashed border-outline-variant/30 rounded-lg p-4 text-center">No hay piezas registradas en el inventario visual de este taller.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                      {inventario.map(inv => (
                        <button 
                          key={inv.id}
                          onClick={() => handleAddRepuestoInventario(inv)}
                          disabled={inv.cantidad_stock <= 0}
                          className="text-left bg-surface-container hover:bg-surface-container-high transition-colors p-3 rounded-lg border border-outline-variant/20 disabled:opacity-50 disabled:grayscale group"
                        >
                          <p className="text-xs font-bold text-on-surface group-hover:text-primary leading-tight truncate">{inv.nombre_pieza}</p>
                          <div className="flex justify-between items-end mt-2">
                            <span className="text-[10px] font-black text-green-700 font-mono">${inv.precio_venta}</span>
                            <span className="text-[10px] text-on-surface-variant font-black">Stock: {inv.cantidad_stock}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
               </div>

               {/* Repuesto Custom / Externo */}
               <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm border-l-4 border-l-secondary-container">
                 <h3 className="text-lg font-black text-on-surface mb-4">Repuesto Externo / Torno</h3>
                 <form onSubmit={handleAddRepuestoLibre} className="space-y-4">
                    <div>
                       <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Descripción del Ítem</label>
                       <input required type="text" value={customDesc} onChange={e=>setCustomDesc(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm" placeholder="Ej: Rectificado de culata"/>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                       <div>
                         <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Costo Unitario ($)</label>
                         <input required type="number" step="0.01" value={customPrice} onChange={e=>setCustomPrice(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono"/>
                       </div>
                       <div>
                         <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">Cantidad</label>
                         <input required type="number" step="1" value={customQty} onChange={e=>setCustomQty(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono"/>
                       </div>
                    </div>
                    <button type="submit" className="w-full py-2 bg-secondary text-on-secondary rounded-lg font-black tracking-tight text-xs uppercase hover:bg-on-secondary-fixed active:scale-95 transition-all">
                      Agregar a Factura Manualmente
                    </button>
                 </form>
               </div>
              </>
            )}
         </div>
      </div>
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 20px; }
      `}} />
    </div>
  )
}

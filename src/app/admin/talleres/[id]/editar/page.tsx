'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import imageCompression from 'browser-image-compression'

const MapSelector = dynamic(() => import('@/components/MapSelector'), { 
    ssr: false, 
    loading: () => <div className="h-64 bg-surface-container flex items-center justify-center animate-pulse rounded-xl text-outline-variant font-bold">Iniciando GPS satelital...</div>
})

export default function EditarTallerIntegral({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [taller, setTaller] = useState({
    nombre: '',
    telefono: '',
    latitud: '',
    longitud: '',
    redes_fb: '',
    redes_ig: '',
    redes_tk: '',
    logo_url: '',
    rescate_24h: false
  })

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    const { data: t, error } = await supabase.from('talleres').select('*').eq('id', id).single()
    if (t) {
      setTaller({
        nombre: t.nombre || '',
        telefono: t.telefono || '',
        latitud: t.latitud || '',
        longitud: t.longitud || '',
        redes_fb: t.redes_fb || '',
        redes_ig: t.redes_ig || '',
        redes_tk: t.redes_tk || '',
        logo_url: t.logo_url || '',
        rescate_24h: t.rescate_24h || false
      })
    }
    setLoading(false)
  }

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
     if (!e.target.files || e.target.files.length === 0) return
     const file = e.target.files[0]
     setSaving(true)
     try {
       const compressedFile = await imageCompression(file, { maxSizeMB: 0.5, maxWidthOrHeight: 800 })
       const fName = `logo-${id}-${Date.now()}.jpg`
       const { error: uploadError } = await supabase.storage.from('evidencias_autos').upload(`logos/${fName}`, compressedFile)
       if (uploadError) throw uploadError

       const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(`logos/${fName}`)
       setTaller({...taller, logo_url: publicUrl})
       Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Logo Subido. ¡Recuerda Guardar!', showConfirmButton: false, timer: 3000 })
     } catch (err: any) {
       Swal.fire('Error al subir logo', err.message, 'error')
     }
     setSaving(false)
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    
    // Convert to number for lat/lon, or null if empty
    const payload = {
        nombre: taller.nombre,
        telefono: taller.telefono,
        latitud: taller.latitud ? parseFloat(taller.latitud) : null,
        longitud: taller.longitud ? parseFloat(taller.longitud) : null,
        redes_fb: taller.redes_fb,
        redes_ig: taller.redes_ig,
        redes_tk: taller.redes_tk,
        logo_url: taller.logo_url,
        rescate_24h: taller.rescate_24h
    }

    const { error } = await supabase.from('talleres').update(payload).eq('id', id)
    setSaving(false)

    if (error) {
      Swal.fire('Error DB', error.message, 'error')
    } else {
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Taller Actualizado Exitosamente', showConfirmButton: false, timer: 2000 })
      router.push('/admin/talleres')
    }
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>

  return (
    <div className="p-8 max-w-4xl mx-auto w-full">
      <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-6 transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Regresar a Franquicias
      </Link>
      
      <div className="mb-8">
         <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-2">Editor de Franquicia</h1>
         <p className="text-on-surface-variant font-medium text-sm">Configuración integral de la identidad visual, geolocalización y parámetros de contacto de la sede.</p>
      </div>

      <form onSubmit={handleGuardar} className="space-y-8">
         
         {/* SECCIÓN 1: Identidad Básica */}
         <div className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/10 shadow-sm">
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-tertiary-fixed-dim">storefront</span> Identidad Base
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Nombre Comercial</label>
                   <input required type="text" value={taller.nombre} onChange={e=>setTaller({...taller, nombre: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface font-bold p-3" />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Teléfono Principal</label>
                   <input type="text" value={taller.telefono} onChange={e=>setTaller({...taller, telefono: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface p-3" />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Logotipo (Actualización Subida)</label>
                   <div className="flex items-center gap-4">
                     {taller.logo_url ? <img src={taller.logo_url} className="w-12 h-12 rounded-lg object-contain bg-white border border-outline-variant/20" /> : <div className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center text-outline-variant"><span className="material-symbols-outlined">image</span></div>}
                     <div className="flex-1">
                        <input type="file" accept="image/*" onChange={handleUploadLogo} disabled={saving} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface py-2 px-1" />
                     </div>
                   </div>
                </div>
            </div>
         </div>

         {/* SECCIÓN 2: Mapas y Localización */}
         <div className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/10 shadow-sm relative overflow-hidden">
            <div className="absolute right-0 top-0 w-32 h-32 bg-blue-500/5 blur-3xl rounded-full"></div>
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-blue-500">pin_drop</span> Geolocalización
            </h2>
            <p className="text-xs text-on-surface-variant mb-6">Toca sobre el mapa para capturar la Latitud y Longitud exacta de tu taller, para el ecosistema de rescate o guárdalo manual.</p>
            
            <div className="mb-6">
                <MapSelector 
                   latitud={taller.latitud} 
                   longitud={taller.longitud} 
                   onSelect={(lat, lng) => setTaller({ ...taller, latitud: lat.toString(), longitud: lng.toString() })}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Latitud (Modificable)</label>
                   <input type="number" step="any" value={taller.latitud} onChange={e=>setTaller({...taller, latitud: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono text-on-surface p-3" placeholder="-17.3895" />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Longitud (Modificable)</label>
                   <input type="number" step="any" value={taller.longitud} onChange={e=>setTaller({...taller, longitud: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono text-on-surface p-3" placeholder="-66.1568" />
                </div>
            </div>
         </div>

         {/* SECCIÓN 3: Redes Sociales */}
         <div className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/10 shadow-sm">
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-pink-500">public</span> Presencia Digital
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-purple-600">@</span> Instagram (URL)</label>
                   <input type="url" value={taller.redes_ig} onChange={e=>setTaller({...taller, redes_ig: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface p-3" />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-blue-600">f</span> Facebook (URL)</label>
                   <input type="url" value={taller.redes_fb} onChange={e=>setTaller({...taller, redes_fb: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface p-3" />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-black">♪</span> TikTok (URL)</label>
                   <input type="url" value={taller.redes_tk} onChange={e=>setTaller({...taller, redes_tk: e.target.value})} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm text-on-surface p-3" />
                </div>
            </div>
         </div>

         {/* SECCIÓN 4: Swiches Especiales */}
         <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm flex items-center gap-4 cursor-pointer hover:bg-slate-50 transition-colors" onClick={() => setTaller({...taller, rescate_24h: !taller.rescate_24h})}>
            <input type="checkbox" checked={taller.rescate_24h} readOnly className="w-6 h-6 rounded border-slate-300 pointer-events-none" />
            <div>
               <h3 className="font-black text-on-surface">Operaciones de Rescate SOS Activas (24/7)</h3>
               <p className="text-xs text-on-surface-variant">Si habilitas esto, el taller aparecerá con la insignia especial de grúa móvil activa.</p>
            </div>
         </div>

         {/* Submit Action */}
         <div className="pt-4 flex justify-end gap-4">
             <Link href="/admin/talleres" className="px-8 py-3 rounded-xl border border-outline-variant text-on-surface font-bold hover:bg-surface-container transition-colors">Cancelar</Link>
             <button disabled={saving} type="submit" className="px-10 py-3 rounded-xl bg-primary text-on-primary font-black tracking-tight text-lg shadow-xl shadow-primary/20 hover:bg-on-primary-fixed active:scale-95 transition-all flex items-center gap-2">
                 {saving ? <span className="material-symbols-outlined animate-spin text-sm">sync</span> : <span className="material-symbols-outlined text-sm">save</span>}
                 Guardar Configuración
             </button>
         </div>
      </form>
    </div>
  )
}

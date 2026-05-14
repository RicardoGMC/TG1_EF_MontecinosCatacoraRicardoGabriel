'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import imageCompression from 'browser-image-compression'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import Swal from 'sweetalert2'

// Safely import Leaflet Map to avoid SSR issues
const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false })

export default function NuevoTallerPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    nombre: '',
    telefono: '',
    ig: '',
    fb: '',
    tk: '',
    tipo: 'ambos',
    rescate_24h: false
  })
  const [position, setPosition] = useState<[number, number] | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      try {
        const compressedFile = await imageCompression(file, {
          maxSizeMB: 0.2, // Heavy compression for fast mobile load
          maxWidthOrHeight: 512,
          useWebWorker: true
        })
        setLogoFile(compressedFile)
        setLogoPreview(URL.createObjectURL(compressedFile))
      } catch (error) {
        console.error('Compression error:', error)
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      let logo_url = null
      
      // 1. Upload Logo if exists
      if (logoFile) {
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('logos_talleres')
          .upload(fileName, logoFile, { contentType: logoFile.type })

        if (uploadError) throw uploadError
        
        const { data: { publicUrl } } = supabase.storage
          .from('logos_talleres')
          .getPublicUrl(fileName)
          
        logo_url = publicUrl
      }

      // 2. Insert into DB
      const { error: insertError } = await supabase.from('talleres').insert({
        nombre: formData.nombre,
        telefono: formData.telefono,
        latitud: position ? position[0] : null,
        longitud: position ? position[1] : null,
        redes_ig: formData.ig,
        redes_fb: formData.fb,
        redes_tk: formData.tk,
        tipo: formData.tipo,
        rescate_24h: formData.rescate_24h,
        logo_url: logo_url
      })

      if (insertError) throw insertError

      Swal.fire('¡Éxito!', 'Taller registrado correctamente. Ahora puedes asignarle personal.', 'success').then(() => {
        router.push('/admin/talleres')
      })
    } catch (error: any) {
      Swal.fire('Error', error.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-4 transition-colors">
          <span className="material-symbols-outlined text-sm">arrow_back</span> Volver
        </Link>
        <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1">Registrar Sucursal</h1>
        <p className="text-on-surface-variant font-medium">Da de alta una nueva ubicación de taller para operar en la plataforma.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Basic Info */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
          <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-primary">store</span> Datos Maestros
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Nombre Comercial *</label>
              <input 
                required 
                type="text" 
                className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg"
                value={formData.nombre}
                onChange={e => setFormData({...formData, nombre: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Teléfono Master *</label>
              <input 
                required 
                type="text" 
                className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg"
                value={formData.telefono}
                onChange={e => setFormData({...formData, telefono: e.target.value})}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Logotipo Corporativo</label>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-lg bg-surface-container border border-outline-variant/20 flex items-center justify-center overflow-hidden shrink-0">
                  {logoPreview ? (
                     <img src={logoPreview} className="w-full h-full object-cover" alt="Preview"/>
                  ) : (
                    <span className="material-symbols-outlined text-on-surface-variant">image</span>
                  )}
                </div>
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={handleFileChange}
                  className="text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-bold file:bg-primary-container file:text-on-primary-container hover:file:bg-primary hover:file:text-on-primary transition-colors cursor-pointer"
                />
              </div>
              <p className="text-[10px] text-on-surface-variant mt-2 font-medium">Se comprimirá inteligentemente antes de subir.</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Clasificación</label>
                <select 
                  className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"
                  value={formData.tipo}
                  onChange={e => setFormData({...formData, tipo: e.target.value})}
                >
                  <option value="autos">Autos</option>
                  <option value="motos">Motos</option>
                  <option value="ambos">Mixto (Autos/Motos)</option>
                </select>
              </div>
              <div className="flex flex-col justify-end pb-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="rounded text-primary focus:ring-primary"
                    checked={formData.rescate_24h}
                    onChange={e => setFormData({...formData, rescate_24h: e.target.checked})}
                  />
                  <span className="text-sm font-bold text-on-surface">Asistencia / Grúa 24H</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Location Box */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-4">
           <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-outline">location_on</span> Geoposicionamiento
          </h2>
          <p className="text-sm text-on-surface-variant">Haz clic en el mapa para marcar la ubicación geográfica exacta (Lat, Lng) de la sucursal.</p>
          <MapPicker position={position} onChange={setPosition} />
          {position && <p className="text-xs font-bold text-green-600 font-mono">Coordenadas fijadas: {position[0].toFixed(5)}, {position[1].toFixed(5)}</p>}
        </div>

        {/* Social Networks */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
          <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-secondary">public</span> Redes Sociales
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Instagram (Link/User)</label>
              <input 
                type="text" 
                className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"
                value={formData.ig}
                onChange={e => setFormData({...formData, ig: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Facebook (Link/User)</label>
              <input 
                type="text" 
                className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"
                value={formData.fb}
                onChange={e => setFormData({...formData, fb: e.target.value})}
              />
            </div>
            <div>
               <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">TikTok (Link/User)</label>
              <input 
                type="text" 
                className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"
                value={formData.tk}
                onChange={e => setFormData({...formData, tk: e.target.value})}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-4 pt-4">
          <Link 
            href="/admin/talleres" 
            className="px-6 py-3 rounded-lg text-on-surface-variant font-bold hover:bg-surface-container-high transition-colors"
          >
            Cancelar
          </Link>
          <button 
            type="submit" 
            disabled={loading}
            className="px-8 py-3 rounded-lg bg-primary text-on-primary font-black tracking-tight hover:bg-on-primary-fixed-variant active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100 flex items-center gap-2"
          >
            {loading ? <span className="material-symbols-outlined animate-spin text-sm">sync</span> : <span className="material-symbols-outlined text-sm">save</span>}
            {loading ? 'Inicializando Infraestructura...' : 'Registrar Franquicia'}
          </button>
        </div>
      </form>
    </div>
  )
}

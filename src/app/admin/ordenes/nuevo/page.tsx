'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import imageCompression from 'browser-image-compression'
import Link from 'next/link'
import Swal from 'sweetalert2'

export default function CheckinVehiculoPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    placa: '',
    cliente_nombre: '',
    cliente_tel: '',
    taller_id: ''
  })
  const [evidenciaFile, setEvidenciaFile] = useState<File | null>(null)
  const [evidenciaPreview, setEvidenciaPreview] = useState<string | null>(null)
  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])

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
         if (t && t.length > 0) {
            setTalleres(t)
            setFormData(prev => ({...prev, taller_id: t[0].id}))
         }
      } else {
         setFormData(prev => ({...prev, taller_id: p.taller_id}))
      }
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      try {
        const compressed = await imageCompression(file, {
          maxSizeMB: 0.5, // 500kb max for evidence
          maxWidthOrHeight: 1280,
          useWebWorker: true
        })
        setEvidenciaFile(compressed)
        setEvidenciaPreview(URL.createObjectURL(compressed))
      } catch (error) {
        console.error('Error al comprimir:', error)
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!evidenciaFile) {
      Swal.fire('Atención', 'Es estrictamente obligatorio adjuntar una foto de ingreso del vehículo.', 'warning')
      return
    }

    setLoading(true)
    try {
      if (!formData.taller_id) throw new Error('No hay sucursal asignada para la orden.')

      // 2. Insertar Orden de Trabajo
      const { data: orden, error: ordenErr } = await supabase.from('ordenes_trabajo').insert({
        taller_id: formData.taller_id,
        placa: formData.placa.toUpperCase(),
        cliente_nombre: formData.cliente_nombre,
        cliente_tel: formData.cliente_tel,
        estado: 'revision',
        mano_obra_costo: 0,
        total_calculado: 0
      }).select().single()

      if (ordenErr) throw ordenErr

      // 3. Subir Evidencia
      const ext = evidenciaFile.name.split('.').pop()
      const fileName = `${orden.id}-ingreso-${Date.now()}.${ext}`
      
      const { error: uploadErr } = await supabase.storage
        .from('evidencias_autos')
        .upload(fileName, evidenciaFile, { contentType: evidenciaFile.type })
        
      if (uploadErr) throw uploadErr
      const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(fileName)

      // 4. Registrar en Evidencias
      await supabase.from('evidencias').insert({
        orden_id: orden.id,
        url_foto: publicUrl,
        tipo: 'ingreso'
      })

      Swal.fire('Vehículo Recibido', 'El estado del vehículo es ahora: EN REVISIÓN', 'success').then(() => {
        router.push('/admin')
      })

    } catch (err: any) {
      Swal.fire('Error', err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto w-full">
      <div className="mb-8">
        <Link href="/admin" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-4 transition-colors">
          <span className="material-symbols-outlined text-sm">arrow_back</span> Cancelar Recepción
        </Link>
        <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-primary">add_circle</span> Check-in Vehículo
        </h1>
        <p className="text-on-surface-variant font-medium">Recepción primaria. Las evidencias certifican el ingreso para evitar disputas.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-surface-container-lowest p-8 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
        {rol === 'admin' && (
          <div className="bg-primary/5 p-4 rounded-lg border border-primary/20 mb-6">
            <label className="block text-xs font-bold uppercase tracking-widest text-primary mb-2">Seleccionar Franquicia / Sede Operativa *</label>
            <select 
              className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-bold text-slate-700"
              value={formData.taller_id}
              onChange={e => setFormData({...formData, taller_id: e.target.value})}
            >
              {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <p className="text-[10px] text-primary/70 mt-1 font-medium">Estás operando en Modo Dios. Designa en qué Taller ingresará el vehículo.</p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Placa de Identificación *</label>
            <input 
              required 
              type="text" 
              maxLength={7}
              placeholder="Ej: AB123 CD"
              className="w-full text-2xl font-mono uppercase bg-surface-container-low border-outline-variant/20 rounded-lg text-on-surface"
              value={formData.placa}
              onChange={e => setFormData({...formData, placa: e.target.value})}
            />
          </div>

          <div>
             <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Propietario *</label>
             <input 
              required 
              type="text" 
              className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm"
              value={formData.cliente_nombre}
              onChange={e => setFormData({...formData, cliente_nombre: e.target.value})}
            />
          </div>

          <div>
             <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">WhatsApp del Cliente *</label>
             <input 
              required 
              type="tel" 
              placeholder="+591 70000000"
              className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-mono"
              value={formData.cliente_tel}
              onChange={e => setFormData({...formData, cliente_tel: e.target.value})}
            />
             <p className="text-[10px] text-on-surface-variant mt-1">Este número se usará para notificaciones automáticas.</p>
          </div>
        </div>

        <div className="border-t border-outline-variant/10 pt-6">
          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-4">
            <span className="material-symbols-outlined">linked_camera</span> Fotografía Estructural (Evidencia) *
          </label>
          <div className="flex flex-col md:flex-row gap-6 items-start">
             <div className="w-full md:w-1/2 cursor-pointer relative group">
                <input 
                  required
                  type="file" 
                  accept="image/*"
                  capture="environment" // Forces back camera on mobile
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  onChange={handleFileChange}
                />
                <div className={`w-full aspect-video rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all ${evidenciaPreview ? 'border-primary bg-primary/5' : 'border-outline-variant/30 bg-surface-container hover:bg-surface-container-high'}`}>
                   {evidenciaPreview ? (
                     <img src={evidenciaPreview} className="w-full h-full object-cover rounded-lg" alt="Preview"/>
                   ) : (
                     <>
                        <span className="material-symbols-outlined text-4xl text-outline mb-2 group-hover:text-primary transition-colors">add_a_photo</span>
                        <span className="text-xs font-bold text-outline group-hover:text-primary transition-colors">Tocar para tomar foto</span>
                     </>
                   )}
                </div>
             </div>
             <div className="w-full md:w-1/2">
               <ul className="text-xs text-on-surface-variant space-y-2 mt-2">
                 <li className="flex items-start gap-2"><span className="material-symbols-outlined text-sm text-green-600">check_circle</span> Asegura enfocar golpes o raspones preexistentes.</li>
                 <li className="flex items-start gap-2"><span className="material-symbols-outlined text-sm text-green-600">check_circle</span> Se comprimirá usando WebWorkers sin gastar megas de subida en móviles.</li>
               </ul>
             </div>
          </div>
        </div>

        <div className="pt-6">
           <button 
             type="submit" 
             disabled={loading}
             className="w-full py-4 rounded-xl bg-primary text-on-primary font-black tracking-tight text-lg hover:bg-on-primary-fixed active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2 shadow-xl shadow-primary/20"
           >
             {loading ? <span className="material-symbols-outlined animate-spin">sync</span> : <span className="material-symbols-outlined">inventory_2</span>}
             {loading ? 'Subiendo evidencia cifrada...' : 'Aperturar Orden de Trabajo'}
           </button>
        </div>
      </form>
    </div>
  )
}

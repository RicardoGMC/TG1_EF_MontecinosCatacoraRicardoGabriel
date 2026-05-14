'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { supabase } from '@/lib/supabase'

export default function SearchForm() {
  const [placa, setPlaca] = useState('')
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()

    const formattedPlaca = placa.toUpperCase()
    
    // Loader
    Swal.fire({
      title: 'Buscando vehículo...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading()
      },
    })
    setLoading(true)

    try {
      // Call RPC to get UUID securely via Placa
      const { data: uuid, error } = await supabase.rpc('get_order_uuid_by_placa', { p_placa: formattedPlaca })
      
      if (error || !uuid) {
        Swal.fire({
          icon: 'error',
          title: 'No Autorizado o No Existe',
          text: 'Placa no encontrada en los registros activos.',
          confirmButtonText: 'Reintentar',
          confirmButtonColor: '#ec6200'
        })
        setLoading(false)
        return
      }

      Swal.fire({
        icon: 'success',
        title: '¡Vehículo encontrado!',
        text: 'Cargando expediente...',
        timer: 1500,
        showConfirmButton: false,
      })

      // Navigate to the IDOR protected route
      setTimeout(() => {
        router.push(`/consulta/${uuid}/${formattedPlaca}`)
      }, 1000)

    } catch (err) {
      Swal.close()
      setLoading(false)
    }
  }

  const handlePlacaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (val.length > 7) val = val.slice(0, 7)
    setPlaca(val)
  }

  return (
    <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-4 w-full">
      <div className="relative flex-1">
        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant font-bold">search</span>
        <input 
          type="text" 
          placeholder="Placa Ej: 1234ABC" 
          value={placa}
          onChange={handlePlacaChange}
          className="w-full bg-surface-container-highest border-none rounded-xl pl-12 pr-4 py-4 text-xl font-bold font-mono tracking-widest text-on-surface focus:ring-4 focus:ring-on-primary-container/20 transition-all placeholder:text-outline-variant"
          required
        />
      </div>
      <button 
        type="submit" 
        disabled={placa.length < 3 || loading}
        className="safety-glow text-white px-8 py-4 rounded-xl font-black text-lg shadow-2xl active:scale-95 duration-200 disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center min-w-[180px]"
      >
        {loading ? 'Buscando...' : 'Consultar Estado'}
      </button>
    </form>
  )
}

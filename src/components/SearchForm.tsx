'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { supabase } from '@/lib/supabase'
import { sanitizePlaca, validatePlaca } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'

export default function SearchForm() {
  const [placa, setPlaca] = useState('')
  const [touched, setTouched] = useState(false)
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const placaCheck = validatePlaca(placa)

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!placaCheck.valid) return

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
    setPlaca(sanitizePlaca(e.target.value))
    setTouched(true)
  }

  return (
    <form onSubmit={handleSearch} noValidate className="flex flex-col gap-2 w-full">
      <div className="flex flex-col sm:flex-row gap-4 w-full">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant font-bold">search</span>
          <input 
            type="text" 
            placeholder="Placa Ej: 1234ABC" 
            value={placa}
            maxLength={8}
            onChange={handlePlacaChange}
            className={getFieldClass(
              'w-full bg-surface-container-highest rounded-xl pl-12 pr-4 py-4 text-xl font-bold font-mono tracking-widest text-on-surface outline-none transition-all placeholder:text-outline-variant',
              { touched, hasValue: placa.length > 0, valid: placaCheck.valid }
            )}
            required
          />
        </div>
        <button 
          type="submit" 
          disabled={!placaCheck.valid || loading}
          className="safety-glow text-white px-8 py-4 rounded-xl font-black text-lg shadow-2xl active:scale-95 duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center min-w-[180px]"
        >
          {loading ? 'Buscando...' : 'Consultar Estado'}
        </button>
      </div>
      <FieldFeedback
        touched={touched}
        hasValue={placa.length > 0}
        valid={placaCheck.valid}
        error={placaCheck.error}
        validText="Formato de placa válido"
      />
    </form>
  )
}

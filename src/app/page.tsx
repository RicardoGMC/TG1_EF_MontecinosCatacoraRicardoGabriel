'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { Facebook, Instagram, Twitter } from 'lucide-react'
import { useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { sanitizePlaca, validatePlaca } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'

export default function Home() {
  const [placa, setPlaca] = useState('')
  const [placaTouched, setPlacaTouched] = useState(false)
  const [trackerResult, setTrackerResult] = useState<any>(null)
  const [loadingTracker, setLoadingTracker] = useState(false)
  const [errorTracker, setErrorTracker] = useState('')

  const placaCheck = validatePlaca(placa)

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault()
    setPlacaTouched(true)
    if (!placaCheck.valid) return
    
    setLoadingTracker(true)
    setErrorTracker('')
    setTrackerResult(null)

    const { data, error } = await supabase.rpc('rastrear_vehiculo', { placa_busqueda: placa.trim() })
    
    if (error) {
      setErrorTracker('Error al consultar. Por favor intente luego.')
    } else if (data && data.length > 0) {
      setTrackerResult(data[0])
    } else {
      setErrorTracker('No hay coincidencias activas para esa patente.')
    }
    setLoadingTracker(false)
  }

  const getTimelineStep = (status: string, current: string) => {
    const order = ['revision', 'reparacion', 'listo', 'entregado']
    const idxTarget = order.indexOf(status)
    const idxCurrent = order.indexOf(current)
    
    if (idxTarget < idxCurrent) return { icon: 'check_circle', bclass: 'bg-green-600 text-white border-green-600', textClass: 'text-green-600 font-bold' }
    if (idxTarget === idxCurrent) return { icon: 'sync', bclass: 'bg-primary text-on-primary border-primary animate-pulse', textClass: 'text-primary font-black' }
    return { icon: 'pending', bclass: 'bg-surface-container-high text-on-surface-variant border-outline-variant/30', textClass: 'text-on-surface-variant font-medium' }
  }

  const bounceTransition: any = {
    type: "spring",
    stiffness: 400,
    damping: 17
  }

  return (
    <div className="bg-background text-on-surface min-h-screen font-body antialiased flex flex-col">
      {/* TopNavBar */}
      <header className="fixed top-0 w-full z-50 bg-white/70 backdrop-blur-md shadow-xl shadow-slate-900/5">
        <div className="flex items-center justify-between px-6 py-3 w-full">
          <div className="flex items-center gap-8">
            <span className="text-xl font-black tracking-tighter text-slate-900 flex items-center gap-2">
              <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
              WorkshopPro
            </span>
          </div>
          <div className="flex items-center gap-4">
            <motion.div 
               whileHover={{ scale: 1.05 }}
               whileTap={{ scale: 0.95 }}
               className="hidden md:block"
            >
              <Link href="/login" className="text-slate-600 font-semibold px-4 py-2 hover:bg-slate-50 rounded-md transition-colors">
                Operator Login
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      <main className="pt-24 flex-1">
        {/* Hero Section */}
        <section className="relative px-6 py-20 lg:py-32 overflow-hidden">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-16 items-center">
            <div className="z-10">
              <span className="inline-block px-3 py-1 mb-6 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold uppercase tracking-widest">
                Diagnóstico Transparente
              </span>
              <motion.h1 
                className="text-5xl lg:text-7xl font-extrabold tracking-tighter text-on-surface mb-8 leading-[1.1]"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                Supervisa el estado de tu <span className="text-on-primary-container">Auto o Moto</span> en tiempo real.
              </motion.h1>
              <motion.p 
                className="text-xl text-on-surface-variant mb-10 max-w-xl leading-relaxed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              >
                Transparencia total en el proceso de mantenimiento. Consulta reparaciones, partes cambiadas y evidencias de tu vehículo al instante.
              </motion.p>
              
              <motion.div 
                className="w-full max-w-2xl bg-surface-container-lowest p-6 rounded-2xl shadow-xl border border-outline-variant/10"
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.4 }}
              >
                <div className="bg-surface-container-low/80 backdrop-blur-3xl p-8 rounded-3xl border border-outline-variant/10 shadow-lg">
                  <form onSubmit={handleTrack} noValidate className="space-y-2">
                    <div className="flex gap-4">
                      <input 
                        type="text" 
                        value={placa}
                        maxLength={8}
                        onChange={e => {
                          setPlaca(sanitizePlaca(e.target.value))
                          setPlacaTouched(true)
                        }}
                        placeholder="Digita tu Placa (Ej: 1234ABC o ABC-123)" 
                        className={getFieldClass(
                          'flex-1 bg-surface-container-highest rounded-xl px-6 py-4 text-on-surface placeholder:text-on-surface-variant font-mono text-lg uppercase outline-none transition-all',
                          { touched: placaTouched, hasValue: placa.length > 0, valid: placaCheck.valid }
                        )}
                      />
                      <button disabled={loadingTracker || !placaCheck.valid} type="submit" className="bg-primary text-on-primary px-8 py-4 rounded-xl font-black tracking-tight hover:bg-on-primary-fixed-variant transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        {loadingTracker ? <span className="material-symbols-outlined animate-spin">sync</span> : <span className="material-symbols-outlined">search</span>} 
                        {loadingTracker ? 'Rastreando' : 'Track'}
                      </button>
                    </div>
                    <FieldFeedback
                      touched={placaTouched}
                      hasValue={placa.length > 0}
                      valid={placaCheck.valid}
                      error={placaCheck.error}
                      validText="Formato de placa válido"
                    />
                  </form>

                  <AnimatePresence>
                    {errorTracker && (
                      <motion.p initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="mt-4 text-error font-medium flex items-center justify-center gap-2">
                        <span className="material-symbols-outlined">warning</span> {errorTracker}
                      </motion.p>
                    )}
                    {trackerResult && (
                      <motion.div initial={{opacity:0, y:-10}} animate={{opacity:1, y:0}} exit={{opacity:0, y:-10}} className="mt-8 border-t border-outline-variant/10 pt-8">
                         <div className="flex items-center justify-between mb-8">
                           <div className="flex items-center gap-4">
                              {trackerResult.foto ? (
                                 <img src={trackerResult.foto} className="w-16 h-16 rounded-xl object-cover border border-outline-variant/10" alt="Ingreso"/>
                              ) : (
                                <div className="w-16 h-16 bg-surface-container rounded-xl flex items-center justify-center">
                                   <span className="material-symbols-outlined text-outline">directions_car</span>
                                </div>
                              )}
                              <div className="text-left">
                                 <h4 className="text-xs font-black text-on-surface-variant tracking-widest uppercase mb-1">Tu Vehículo en:</h4>
                                 <p className="font-bold text-on-surface flex items-center gap-1"><span className="material-symbols-outlined text-sm text-primary">store</span> {trackerResult.taller_nombre}</p>
                              </div>
                           </div>
                           <div className="text-right">
                              <p className="text-[10px] font-black uppercase text-on-surface-variant tracking-widest mb-1">Presupuesto</p>
                              <p className="font-mono text-2xl font-black text-on-surface">${trackerResult.total.toFixed(2)}</p>
                           </div>
                         </div>

                         {/* Timeline */}
                         <div className="relative">
                            <div className="absolute top-5 left-8 right-8 h-1 bg-surface-container-highest rounded-full -z-10"></div>
                            <div className="flex justify-between relative z-10">
                              {['revision', 'reparacion', 'listo', 'entregado'].map((status, i) => {
                                 const conf = getTimelineStep(status, trackerResult.estado)
                                 const titles = ['Inspección', 'En Reparación', 'Alistado', 'Finalizado']
                                 return (
                                   <div key={status} className="flex flex-col items-center">
                                     <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center mb-2 shadow-sm ${conf.bclass} ${conf.icon === 'sync' ? 'animate-pulse' : ''}`}>
                                       <span className={`material-symbols-outlined text-sm ${conf.icon==='sync'?'animate-spin':''}`}>{conf.icon}</span>
                                     </div>
                                     <span className={`text-[10px] uppercase tracking-widest ${conf.textClass}`}>{titles[i]}</span>
                                   </div>
                                 )
                              })}
                            </div>
                         </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            </div>
            
            <div className="relative hidden lg:block">
              <motion.div 
                className="absolute -top-20 -right-20 w-96 h-96 bg-primary/5 rounded-full blur-3xl"
                animate={{ scale: [1, 1.1, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 8, repeat: Infinity }}
              />
              <motion.div 
                className="bg-surface-container-lowest rounded-2xl shadow-2xl overflow-hidden border border-outline-variant/10"
                initial={{ x: 50, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.3 }}
              >
                <img 
                  alt="Car and Motorcycle Workshop Dashboard" 
                  className="w-full h-auto object-cover" 
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuCxNMqeEuI0pT35tHWHcdhTuxAQBMCYwSFbygGB26To2SAsSa7pldZBB56FWJ_pWy2yBDB6WkSPNISwhYbzHa6Ihkeox3dHYeTaKpI6FbB26DWV0jB-OqccuWtvcVRtbRc2Mo7zzp_oGnzZ3UjLO9jtIKEL4fW8aDb39NP67b64r5VO_Hsp6Tp9t0s4zvMfizuoqXWafdrTOan54QtEeggTNkZWmJinCEaAvooWhjPt-na7vBHn53xljmkd0mGLXx0KvQ90dWpVZpE" 
                />
              </motion.div>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section className="py-24 bg-surface-container-low">
          <div className="max-w-7xl mx-auto px-6">
            <div className="mb-16 text-center max-w-2xl mx-auto">
              <h2 className="text-3xl font-black tracking-tight text-on-surface mb-4">Ingeniería para la Confianza</h2>
              <p className="text-on-surface-variant">Ya sea de dos o cuatro ruedas, eliminamos la incertidumbre con seguimiento minucioso.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 h-auto lg:h-[600px]">
              {/* Comprehensive Dashboard */}
              <motion.div 
                className="md:col-span-8 bg-surface-container-lowest p-8 rounded-2xl flex flex-col justify-between relative overflow-hidden group"
                whileHover={{ y: -5 }}
                transition={bounceTransition}
              >
                <div className="relative z-10">
                  <div className="w-12 h-12 bg-primary-container/10 rounded-lg flex items-center justify-center mb-6">
                    <span className="material-symbols-outlined text-on-primary-container" data-icon="dashboard">dashboard</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">Información Clara y Financiera</h3>
                  <p className="text-on-surface-variant max-w-md">Consulta qué piezas hemos cambiado y visualiza cómo evoluciona la cotización técnica aprobada.</p>
                </div>
                <div className="mt-8 relative h-48 md:h-64 rounded-xl overflow-hidden border border-outline-variant/10">
                  <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAwcKQ88R9cX6_GynExDSZjAQJ4h9rXH-eQEBCHvb6KdxLdnFaVLiqc70TFTtUHHOiS3jewOSETdQSHxg3l4YtQS3cvQ4deYHB3GTrpkT5PVFGoCeOF6GqgcUsQ2GLm4A_RO1VB2YSYtOnS5tiHnj1AKTYlOqiviPsGRC0na_AdM0uM1CK2THNPOb7x9c040-T7VDPAzcXHAhUc5kPBEVRfKt4t3LUSilMRhiMbpg6FXWkuux8hLB0_ddWX67CGUQIVQ96WgscPTRQ" className="w-full h-full object-cover grayscale opacity-50 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700" alt="Motorcycle diagnostics" />
                </div>
              </motion.div>

              {/* Vehicle Management */}
              <motion.div 
                className="md:col-span-4 bg-tertiary text-on-tertiary p-8 rounded-2xl flex flex-col justify-between"
                whileHover={{ y: -5 }}
                transition={bounceTransition}
              >
                <div>
                  <div className="w-12 h-12 bg-on-tertiary/10 rounded-lg flex items-center justify-center mb-6">
                    <span className="material-symbols-outlined text-on-tertiary" data-icon="two_wheeler">two_wheeler</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4">Historial de Flota</h3>
                  <p className="text-on-tertiary/70">Asignamos un registro completo mediante placa para acceso 100% encriptado e invisible a terceros.</p>
                </div>
                <ul className="mt-8 space-y-4">
                  <li className="flex items-center gap-3 text-sm"><span className="material-symbols-outlined text-on-tertiary-container" data-icon="check_circle">check_circle</span> Protección IDOR</li>
                  <li className="flex items-center gap-3 text-sm"><span className="material-symbols-outlined text-on-tertiary-container" data-icon="check_circle">check_circle</span> RLS Aislado</li>
                </ul>
              </motion.div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 w-full py-12 px-8 border-t border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-7xl mx-auto items-end">
          <div>
            <span className="text-lg font-black text-white block mb-4">WorkshopPro</span>
            <p className="text-slate-500 text-sm mb-6">The definitive operating system for modern automotive and motorcycle workshops.</p>
            <div className="flex items-center gap-4 text-slate-400">
              <a href="#" className="hover:text-white transition-colors"><Facebook size={20} strokeWidth={1.5}/></a>
              <a href="#" className="hover:text-white transition-colors"><Instagram size={20} strokeWidth={1.5}/></a>
              <a href="#" className="hover:text-white transition-colors"><Twitter size={20} strokeWidth={1.5}/></a>
            </div>
          </div>
          <div className="flex flex-col gap-4 md:text-right text-left mt-6 md:mt-0">
            <p className="text-xs text-slate-500 mt-auto">© 2026 WorkshopPro Industrial. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

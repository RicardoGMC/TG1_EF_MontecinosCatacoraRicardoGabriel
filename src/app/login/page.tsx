'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { sanitizeEmail, validateEmail, validatePassword } from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Swal from 'sweetalert2'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState({ email: false, password: false })
  const [loading, setLoading] = useState(false)

  const emailCheck = validateEmail(email)
  const passwordLocked = !emailCheck.valid
  const passwordCheck = validatePassword(password, 6)
  const canSubmit = emailCheck.valid && passwordCheck.valid && !loading

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    if (!emailCheck.valid || !passwordCheck.valid) return
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      Swal.fire({
        icon: 'error',
        title: 'Error de Autenticación',
        text: error.message
      })
      setLoading(false)
    } else {
      const { data: access } = await supabase.rpc('get_my_portal_access')
      if (access && access.puede_ingresar === false) {
        await supabase.auth.signOut()
        const isUserInactive = !access.has_profile || access.is_active === false
        Swal.fire({
          icon: 'error',
          title: isUserInactive ? 'Usuario Desactivado' : 'Sucursal Inactiva',
          text: isUserInactive
            ? 'Tu cuenta ha sido desactivada para el ingreso al portal. Contacta con el administrador.'
            : `La sucursal "${access.taller_nombre || 'asignada'}" se encuentra inactiva o con licencia vencida.`
        })
        setLoading(false)
        return
      }

      const destino = access?.rol === 'mecanico' ? '/admin/ordenes' : '/admin'
      Swal.fire({
        icon: 'success',
        title: '¡Bienvenido!',
        text: 'Redirigiendo al panel...',
        timer: 1500,
        showConfirmButton: false
      }).then(() => {
        router.push(destino)
      })
    }
  }

  return (
    <div className="bg-surface font-body text-on-surface antialiased min-h-screen flex items-center justify-center overflow-x-hidden py-8">
      {/* Background Layer */}
      <div className="fixed inset-0 z-0">
        <div className="absolute inset-0 bg-surface"></div>
        <div 
          className="absolute inset-0 opacity-10 bg-cover bg-center" 
          style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuDHdfoWSCMXefLQ8mqxOGJTElR5TH4uJJhYmbHxlTKOEKOAu1KwS3Jfx6s-E8SB7Z208y1EmqG52aqQ5M9ntKWSziHlfpGdBdT1eefDGTmwHMe6ovFO9-IooYHP9vniXfsl6yBf5CWreb7RNoE0MQBO9kWaBcK9ApGGVhgsW5dyFQS7p86a2dXFOKk0k_goVmO48mwP-BUk_f837jg-ubshZ6GIWlNSB8KNi3fAYm_ZZB2jEVihXOi74XWO4uhMwDPqYB0G3VL6BhY')", filter: 'grayscale(100%) contrast(120%)' }}
        ></div>
        {/* Decorative Geometric Panels */}
        <div className="absolute top-0 right-0 w-1/3 h-screen bg-surface-container-low -skew-x-12 transform translate-x-1/2"></div>
        <div className="absolute bottom-0 left-0 w-1/4 h-1/2 bg-surface-container-high/30 skew-y-6 transform -translate-x-1/4"></div>
      </div>

      <main className="relative z-10 w-full max-w-md px-4 sm:px-6">
        <motion.div 
          className="flex flex-col items-center mb-8 sm:mb-10"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-primary-container rounded flex items-center justify-center text-on-primary-container">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
            </div>
            <h1 className="text-3xl font-black tracking-tighter text-on-surface">Mecánico Pro</h1>
          </div>
          <p className="text-on-surface-variant font-medium tracking-tight text-sm uppercase opacity-70">Sistema de Gestión Automotriz</p>
        </motion.div>

        <motion.div 
          className="bg-surface-container-lowest p-5 sm:p-8 rounded-xl shadow-xl border border-outline-variant/10"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          <header className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-on-surface mb-1">Acceso de Personal</h2>
            <p className="text-sm text-on-surface-variant">Ingrese sus credenciales para acceder al panel operativo.</p>
          </header>

          <form onSubmit={handleLogin} noValidate className="space-y-6">
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant" htmlFor="email">Correo Electrónico *</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-on-surface-variant">
                  <span className="material-symbols-outlined text-sm">alternate_email</span>
                </div>
                <input 
                  className={getFieldClass(
                    'block w-full pl-10 pr-4 py-3 bg-surface-container-low rounded-lg text-on-surface placeholder:text-outline/50 outline-none transition-all duration-200',
                    { touched: touched.email, hasValue: email.length > 0, valid: emailCheck.valid }
                  )}
                  id="email" type="email" placeholder="usuario@taller.com" required 
                  value={email}
                  onChange={(e) => {
                    setEmail(sanitizeEmail(e.target.value))
                    setTouched(prev => ({ ...prev, email: true }))
                  }}
                />
              </div>
              <FieldFeedback
                touched={touched.email}
                hasValue={email.length > 0}
                valid={emailCheck.valid}
                error={emailCheck.error}
                validText="Correo electrónico válido"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant" htmlFor="password">Contraseña Segura *</label>
              </div>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-on-surface-variant">
                  <span className="material-symbols-outlined text-sm">{passwordLocked ? 'lock' : 'key'}</span>
                </div>
                <input 
                  className={getFieldClass(
                    'block w-full pl-10 pr-4 py-3 bg-surface-container-low rounded-lg text-on-surface placeholder:text-outline/50 outline-none transition-all duration-200',
                    { locked: passwordLocked, touched: touched.password, hasValue: password.length > 0, valid: passwordCheck.valid }
                  )}
                  id="password" type="password" placeholder="••••••••" required 
                  disabled={passwordLocked}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setTouched(prev => ({ ...prev, password: true }))
                  }}
                />
              </div>
              <FieldFeedback
                locked={passwordLocked}
                lockedBy="Correo Electrónico"
                touched={touched.password}
                hasValue={password.length > 0}
                valid={passwordCheck.valid}
                error={passwordCheck.error}
                validText="Contraseña lista para autenticar"
              />
            </div>

            <motion.button 
              type="submit" 
              disabled={!canSubmit}
              whileHover={canSubmit ? { scale: 1.02 } : {}}
              whileTap={canSubmit ? { scale: 0.98 } : {}}
              className="w-full flex justify-center items-center gap-2 py-3.5 px-4 rounded-lg bg-gradient-to-r from-primary-container to-primary text-on-primary font-bold tracking-tight shadow-lg shadow-on-primary-container/10 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-xl">login</span>
              {loading ? 'Validando...' : 'Ingresar al Sistema'}
            </motion.button>
          </form>
        </motion.div>

        <footer className="mt-10 text-center flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="px-3.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-xs font-bold text-on-surface-variant transition-colors flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-sm">arrow_back</span>
              Volver al Portal de Clientes
            </Link>
            <button
              type="button"
              onClick={() =>
                Swal.fire(
                  'Asistencia de Acceso',
                  'Si olvidaste tu contraseña o tu cuenta fue desactivada, solicita el restablecimiento directo al Super Administrador de la cadena de talleres «ROY».',
                  'info'
                )
              }
              className="px-3.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-slate-200 text-xs font-bold text-on-surface-variant transition-colors flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-sm">help</span>
              ¿Problemas para ingresar?
            </button>
          </div>
          <p className="text-[10px] uppercase tracking-widest text-on-surface-variant/50 font-bold mt-1">
            © 2026 Mecánico Pro — Talleres «ROY». Todos los derechos reservados.
          </p>
        </footer>
      </main>

      {/* Indicador de Estado en Español */}
      <div className="fixed bottom-8 right-8 hidden lg:block opacity-50">
        <div className="bg-surface-container-high p-4 rounded-xl border border-outline-variant/20 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase text-on-surface-variant">
            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
            Servidor en Nube Activo
          </div>
          <div className="flex items-center gap-3">
            <div className="w-12 h-1 bg-surface-variant rounded-full overflow-hidden">
              <div className="h-full w-2/3 bg-emerald-600"></div>
            </div>
            <span className="text-[9px] font-mono font-bold text-on-surface-variant">CONEXIÓN SEGURA</span>
          </div>
        </div>
      </div>
    </div>
  )
}

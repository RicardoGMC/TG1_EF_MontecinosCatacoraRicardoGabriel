'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  sanitizeEmail,
  sanitizeGeneralText,
  sanitizePersonName,
  sanitizePhone,
  validateEmail,
  validatePassword,
  validatePersonName,
  validatePhone,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { motion, AnimatePresence } from 'framer-motion'

interface UsuarioDirectorio {
  id: string
  email: string
  nombre_completo: string | null
  telefono: string | null
  created_at: string
  last_sign_in_at: string | null
  tiene_perfil: boolean
  rol: string
  usuario_activo: boolean
  taller_id: string | null
  taller_nombre: string | null
  taller_tipo: string | null
  fecha_vencimiento: string | null
  dias_restantes: number | null
  sucursal_activa: boolean
  acceso_portal_efectivo: boolean
}

export default function AdministracionUsuariosPage() {
  const [usuarios, setUsuarios] = useState<UsuarioDirectorio[]>([])
  const [talleres, setTalleres] = useState<any[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [miRol, setMiRol] = useState('')
  const [miTallerId, setMiTallerId] = useState<string>('')
  const [miTallerNombre, setMiTallerNombre] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState<string | null>(null)

  const isSuperAdmin = miRol === 'admin'
  const isJefe = miRol === 'jefe'

  // Filtros en tiempo real
  const [busqueda, setBusqueda] = useState('')
  const [filtroRol, setFiltroRol] = useState('todos')
  const [filtroUsuario, setFiltroUsuario] = useState<'todos' | 'activos' | 'inactivos'>('todos')
  const [filtroSucursalEstado, setFiltroSucursalEstado] = useState<'todas' | 'activa' | 'inactiva' | 'global'>('todas')
  const [filtroTallerId, setFiltroTallerId] = useState('todos')

  // Formulario colapsable de Nuevo Usuario (secuencial en tiempo real)
  const [showCreate, setShowCreate] = useState(false)
  const [creando, setCreando] = useState(false)
  const [nuevoForm, setNuevoForm] = useState({
    nombre_completo: '',
    email: '',
    password: '',
    taller_id: '',
    rol: ''
  })
  const [touchedCreate, setTouchedCreate] = useState({
    nombre_completo: false,
    email: false,
    password: false,
    taller_id: false,
    rol: false
  })

  // Modal de Edición de Información de Usuario
  const [editTarget, setEditTarget] = useState<UsuarioDirectorio | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editForm, setEditForm] = useState({
    email: '',
    rol: 'mecanico',
    taller_id: '',
    nombre_completo: '',
    telefono: '',
    is_active: true
  })
  const [touchedEdit, setTouchedEdit] = useState({
    email: false,
    rol: false,
    taller_id: false,
    nombre_completo: false,
    telefono: false
  })

  // Modal de Cambio de Contraseña (exclusivo Super Administrador)
  const [pwdTarget, setPwdTarget] = useState<UsuarioDirectorio | null>(null)
  const [savingPwd, setSavingPwd] = useState(false)
  const [showPwdText, setShowPwdText] = useState(false)
  const [pwdForm, setPwdForm] = useState({
    password: '',
    confirmPassword: ''
  })
  const [touchedPwd, setTouchedPwd] = useState({
    password: false,
    confirmPassword: false
  })

  // =========================================================
  // VALIDACIONES EN TIEMPO REAL: NUEVO USUARIO
  // =========================================================
  const effectiveCreateRol = isJefe ? 'mecanico' : nuevoForm.rol
  const effectiveCreateTaller = isJefe ? miTallerId : nuevoForm.taller_id

  const createNombreCheck = validatePersonName(nuevoForm.nombre_completo, 'El nombre completo')
  const createEmailLocked = !createNombreCheck.valid
  const createEmailCheck = validateEmail(nuevoForm.email)
  const createPassLocked = createEmailLocked || !createEmailCheck.valid
  const createPassCheck = validatePassword(nuevoForm.password, 6)
  const createRolLocked = createPassLocked || !createPassCheck.valid
  const createRolCheck = validateSelect(effectiveCreateRol, 'un rol')

  // Solo Jefe de Taller y Mecánico obligan a tener sucursal física; Super Admin y Soporte pueden quedar en Sucursal Global
  const createNeedsBranch = effectiveCreateRol === 'jefe' || effectiveCreateRol === 'mecanico'
  const createTallerLocked = createRolLocked || !createRolCheck.valid
  const createTallerCheck = createNeedsBranch
    ? validateSelect(effectiveCreateTaller, 'una sucursal')
    : { valid: true, error: '' }

  const canCreate =
    createNombreCheck.valid &&
    createEmailCheck.valid &&
    createPassCheck.valid &&
    createRolCheck.valid &&
    createTallerCheck.valid &&
    !creando

  // =========================================================
  // VALIDACIONES EN TIEMPO REAL: MODAL EDITAR INFORMACIÓN
  // =========================================================
  const effectiveEditRol = isJefe ? 'mecanico' : editForm.rol
  const effectiveEditTaller = isJefe ? miTallerId : editForm.taller_id

  const editEmailCheck = validateEmail(editForm.email)
  const editRolLocked = !editEmailCheck.valid
  const editRolCheck = validateSelect(effectiveEditRol, 'un rol')
  const editNeedsBranch = effectiveEditRol === 'jefe' || effectiveEditRol === 'mecanico'
  const editTallerLocked = editRolLocked || !editRolCheck.valid
  const editTallerCheck = editNeedsBranch
    ? validateSelect(effectiveEditTaller, 'una sucursal para este rol')
    : { valid: true, error: '' }

  const editNombreLocked = editTallerLocked || !editTallerCheck.valid
  const editNombreHasVal = editForm.nombre_completo.trim().length > 0
  const editNombreCheck = editNombreHasVal
    ? validatePersonName(editForm.nombre_completo, 'El nombre completo')
    : { valid: true, error: '' }

  const editTelLocked = editNombreLocked || (editNombreHasVal && !editNombreCheck.valid)
  const editTelHasVal = editForm.telefono.trim().length > 0
  const editTelCheck = editTelHasVal
    ? validatePhone(editForm.telefono, 'El teléfono')
    : { valid: true, error: '' }

  const canSaveEdit =
    editEmailCheck.valid &&
    editRolCheck.valid &&
    editTallerCheck.valid &&
    editNombreCheck.valid &&
    editTelCheck.valid &&
    !savingEdit

  // =========================================================
  // VALIDACIONES EN TIEMPO REAL: MODAL CAMBIAR CONTRASEÑA
  // =========================================================
  const pwdNewCheck = validatePassword(pwdForm.password, 6)
  const pwdConfirmLocked = !pwdNewCheck.valid
  const pwdConfirmCheck = !pwdForm.confirmPassword
    ? { valid: false, error: 'Debes confirmar la nueva contraseña.' }
    : pwdForm.confirmPassword !== pwdForm.password
      ? { valid: false, error: 'Las contraseñas no coinciden.' }
      : { valid: true, error: '' }

  const canSavePwd = pwdNewCheck.valid && pwdConfirmCheck.valid && !savingPwd

  useEffect(() => {
    fetchInit()
  }, [])

  const fetchInit = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }
    setCurrentUserId(user.id)

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (!p || (p.rol !== 'admin' && p.rol !== 'jefe')) {
      setMiRol(p?.rol || '')
      setLoading(false)
      return
    }

    setMiRol(p.rol)

    if (p.rol === 'jefe' && p.taller_id) {
      setMiTallerId(p.taller_id)
      setNuevoForm(prev => ({ ...prev, rol: 'mecanico', taller_id: p.taller_id }))
      const { data: tSingle } = await supabase.from('talleres').select('id, nombre, fecha_vencimiento').eq('id', p.taller_id).single()
      if (tSingle) {
        setMiTallerNombre(tSingle.nombre)
        setTalleres([tSingle])
      }
      await loadDirectorio()
    } else if (p.rol === 'admin') {
      await Promise.all([loadDirectorio(), loadTalleres()])
    }

    setLoading(false)
  }

  const loadDirectorio = async () => {
    const { data, error } = await supabase.rpc('get_admin_users_directory')
    if (error) {
      console.error('Error cargando directorio:', error)
    } else if (data) {
      setUsuarios(data as UsuarioDirectorio[])
    }
  }

  const loadTalleres = async () => {
    const { data } = await supabase.from('talleres').select('id, nombre, fecha_vencimiento').order('nombre', { ascending: true })
    if (data) setTalleres(data)
  }

  // Abrir Modal Editar Información
  const openEditModal = (u: UsuarioDirectorio) => {
    if (isJefe && u.rol !== 'mecanico') {
      Swal.fire('Acción Restringida', 'Como Jefe de Taller solo puedes editar cuentas con rol Mecánico.', 'info')
      return
    }
    setEditTarget(u)
    setEditForm({
      email: u.email === 'Sin correo' ? '' : u.email,
      rol: isJefe ? 'mecanico' : (u.rol === 'sin_asignar' ? 'mecanico' : u.rol),
      taller_id: isJefe ? miTallerId : (u.taller_id || ''),
      nombre_completo: u.nombre_completo || '',
      telefono: u.telefono || '',
      is_active: u.tiene_perfil ? u.usuario_activo : true
    })
    setTouchedEdit({
      email: false,
      rol: false,
      taller_id: false,
      nombre_completo: false,
      telefono: false
    })
  }

  // Guardar Edición de Información
  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTarget) return
    setTouchedEdit({
      email: true,
      rol: true,
      taller_id: true,
      nombre_completo: editNombreHasVal,
      telefono: editTelHasVal
    })
    if (!canSaveEdit) return

    setSavingEdit(true)
    const { data: sessionData } = await supabase.auth.getSession()

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/update-staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionData?.session?.access_token}`
        },
        body: JSON.stringify({
          target_user_id: editTarget.id,
          email: editForm.email.trim(),
          nombre_completo: editForm.nombre_completo.trim(),
          telefono: editForm.telefono.trim(),
          rol: effectiveEditRol,
          taller_id: effectiveEditTaller || null,
          is_active: editForm.is_active,
          update_profile: true
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el usuario.')

      setEditTarget(null)
      await loadDirectorio()
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Información del usuario actualizada correctamente.',
        showConfirmButton: false,
        timer: 2200
      })
    } catch (err: any) {
      Swal.fire('Error al guardar', err.message || 'Fallo de conexión con el servidor.', 'error')
    } finally {
      setSavingEdit(false)
    }
  }

  // Abrir Modal Cambiar Contraseña (exclusivo Super Admin)
  const openPwdModal = (u: UsuarioDirectorio) => {
    if (!isSuperAdmin) return
    setPwdTarget(u)
    setShowPwdText(false)
    setPwdForm({ password: '', confirmPassword: '' })
    setTouchedPwd({ password: false, confirmPassword: false })
  }

  // Guardar Nueva Contraseña (Super Administrador)
  const handleGuardarPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pwdTarget || !isSuperAdmin) return
    setTouchedPwd({ password: true, confirmPassword: true })
    if (!canSavePwd) return

    setSavingPwd(true)
    const { data: sessionData } = await supabase.auth.getSession()

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/update-staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionData?.session?.access_token}`
        },
        body: JSON.stringify({
          target_user_id: pwdTarget.id,
          new_password: pwdForm.password,
          taller_id: pwdTarget.taller_id
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la contraseña.')

      const targetEmail = pwdTarget.email
      setPwdTarget(null)
      Swal.fire({
        icon: 'success',
        title: 'Contraseña Actualizada',
        text: `Se estableció la nueva contraseña para ${targetEmail} exitosamente.`,
        timer: 2200,
        showConfirmButton: false
      })
    } catch (err: any) {
      Swal.fire('Error al cambiar clave', err.message || 'Fallo de red.', 'error')
    } finally {
      setSavingPwd(false)
    }
  }

  // Activar / Desactivar Acceso al Portal
  const handleTogglePortalAccess = async (u: UsuarioDirectorio) => {
    if (u.id === currentUserId && u.usuario_activo) {
      Swal.fire('Acción Protegida', 'No puedes desactivar tu propia cuenta mientras estás en sesión.', 'info')
      return
    }
    if (isJefe && u.rol !== 'mecanico') {
      Swal.fire('Acción Restringida', 'Como Jefe de Taller solo puedes activar o desactivar cuentas con rol Mecánico.', 'info')
      return
    }

    const nuevoEstado = !u.usuario_activo

    if (!nuevoEstado) {
      const confirm = await Swal.fire({
        title: '¿Desactivar acceso al portal?',
        html: `El usuario <b>${u.email}</b> no podrá iniciar sesión ni operar en el portal hasta que vuelvas a activarlo.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ba1a1a',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Sí, desactivar',
        cancelButtonText: 'Cancelar'
      })
      if (!confirm.isConfirmed) return
    }

    setActionId(u.id)
    const { error } = await supabase.rpc('admin_manage_user_portal', {
      p_target_user_id: u.id,
      p_is_active: nuevoEstado,
      p_rol: u.rol === 'sin_asignar' ? 'mecanico' : u.rol,
      p_taller_id: u.taller_id,
      p_update_assignment: !u.tiene_perfil
    })
    setActionId(null)

    if (error) {
      Swal.fire('Error', error.message, 'error')
    } else {
      await loadDirectorio()
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: nuevoEstado
          ? `Acceso activado para ${u.email}`
          : `Acceso revocado para ${u.email}`,
        showConfirmButton: false,
        timer: 2200
      })
    }
  }

  // Crear Nuevo Usuario (Super Admin = cualquier rol | Jefe = solo Mecánico en su taller)
  const handleCrearUsuario = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouchedCreate({
      nombre_completo: true,
      email: true,
      password: true,
      rol: true,
      taller_id: true
    })
    if (!canCreate) return

    setCreando(true)
    const { data: sessionData } = await supabase.auth.getSession()

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/create-staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionData?.session?.access_token}`
        },
        body: JSON.stringify({
          email: nuevoForm.email.trim(),
          password: nuevoForm.password,
          rol: effectiveCreateRol,
          taller_id: effectiveCreateTaller || null,
          nombre_completo: nuevoForm.nombre_completo.trim()
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el usuario.')

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: isJefe
          ? 'Mecánico registrado y asignado a tu taller.'
          : 'Usuario registrado exitosamente.',
        showConfirmButton: false,
        timer: 2500
      })
      setNuevoForm({
        nombre_completo: '',
        email: '',
        password: '',
        taller_id: isJefe ? miTallerId : '',
        rol: isJefe ? 'mecanico' : ''
      })
      setTouchedCreate({ nombre_completo: false, email: false, password: false, taller_id: false, rol: false })
      setShowCreate(false)
      await loadDirectorio()
    } catch (err: any) {
      Swal.fire('Error al registrar', err.message || 'Fallo de conexión con el servidor.', 'error')
    } finally {
      setCreando(false)
    }
  }

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
      </div>
    )
  }

  if (!isSuperAdmin && !isJefe) {
    return (
      <div className="p-16 text-center max-w-2xl mx-auto mt-10 bg-error/10 text-error rounded-3xl border border-error/20">
        <span className="material-symbols-outlined text-5xl mb-4">gavel</span>
        <h2 className="text-2xl font-black uppercase tracking-widest">Acceso Denegado</h2>
        <p className="font-medium mt-2">Esta sección está restringida a Super Administradores y Jefes de Taller.</p>
      </div>
    )
  }

  // Ocultar rol 'soporte' hasta nuevo aviso (se conserva en BD pero no aparece en interfaz)
  const usuariosVisibles = usuarios.filter(u => u.rol !== 'soporte')

  // Métricas superiores
  const totalUsuarios = usuariosVisibles.length
  const totalActivos = usuariosVisibles.filter(u => u.usuario_activo).length
  const totalInactivos = usuariosVisibles.filter(u => !u.usuario_activo).length
  const totalConPortal = usuariosVisibles.filter(u => u.acceso_portal_efectivo).length

  // Filtrado combinado
  const usuariosFiltrados = usuariosVisibles.filter(u => {
    const term = busqueda.trim().toLowerCase()
    const matchText =
      !term ||
      u.email.toLowerCase().includes(term) ||
      (u.nombre_completo || '').toLowerCase().includes(term) ||
      (u.telefono || '').toLowerCase().includes(term) ||
      (u.taller_nombre || '').toLowerCase().includes(term) ||
      u.rol.toLowerCase().includes(term)

    const matchRol = filtroRol === 'todos' || u.rol === filtroRol

    const matchUserStatus =
      filtroUsuario === 'todos' ||
      (filtroUsuario === 'activos' && u.usuario_activo) ||
      (filtroUsuario === 'inactivos' && !u.usuario_activo)

    const isGlobalUser = !u.taller_id && u.rol === 'admin'

    const matchBranchStatus =
      filtroSucursalEstado === 'todas' ||
      (filtroSucursalEstado === 'activa' && ((Boolean(u.taller_id) && u.sucursal_activa) || isGlobalUser)) ||
      (filtroSucursalEstado === 'inactiva' && Boolean(u.taller_id) && !u.sucursal_activa) ||
      (filtroSucursalEstado === 'global' && !u.taller_id)

    const matchTaller =
      filtroTallerId === 'todos' ||
      (filtroTallerId === 'sin_sede' ? !u.taller_id : u.taller_id === filtroTallerId)

    return matchText && matchRol && matchUserStatus && matchBranchStatus && matchTaller
  })

  const renderRolBadge = (rolStr: string) => {
    switch (rolStr) {
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-primary text-on-primary shadow-sm">
            <span className="material-symbols-outlined text-[13px]">shield_person</span>
            Super Admin
          </span>
        )
      case 'jefe':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-900 border border-blue-300">
            <span className="material-symbols-outlined text-[13px]">supervisor_account</span>
            Jefe de Taller
          </span>
        )
      case 'soporte':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-100 text-cyan-900 border border-cyan-300">
            <span className="material-symbols-outlined text-[13px]">support_agent</span>
            Soporte
          </span>
        )
      case 'mecanico':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-200 text-slate-800 border border-slate-300">
            <span className="material-symbols-outlined text-[13px]">engineering</span>
            Mecánico
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
            <span className="material-symbols-outlined text-[13px]">help</span>
            Sin Rol
          </span>
        )
    }
  }

  const renderSucursalBadge = (u: UsuarioDirectorio) => {
    const isGlobalRole = u.rol === 'admin'

    if (!u.taller_id || !u.taller_nombre) {
      if (isGlobalRole) {
        return (
          <div className="flex flex-col gap-0.5">
            <span className="inline-flex items-center gap-1 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
              <span className="material-symbols-outlined text-[12px]">public</span>
              Global Activa
            </span>
            <span className="text-[10px] text-emerald-700 font-bold">Sin restricción de sede</span>
          </div>
        )
      }

      return (
        <div className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-200 text-slate-700">
            <span className="material-symbols-outlined text-[12px]">domain_disabled</span>
            Sin Sucursal
          </span>
          <span className="text-[10px] text-amber-700 font-semibold">Requiere asignación</span>
        </div>
      )
    }

    if (!u.sucursal_activa) {
      return (
        <div className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-error-container text-error border border-error/20">
            <span className="material-symbols-outlined text-[12px]">event_busy</span>
            Sucursal Inactiva
          </span>
          {u.fecha_vencimiento && (
            <span className="text-[10px] font-mono text-error font-semibold">
              Venció: {u.fecha_vencimiento}
            </span>
          )}
        </div>
      )
    }

    if (u.dias_restantes !== null && u.dias_restantes <= 3) {
      return (
        <div className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-yellow-500/20 text-yellow-800 border border-yellow-500/40">
            <span className="material-symbols-outlined text-[12px]">schedule</span>
            Activa ({u.dias_restantes}d restantes)
          </span>
          <span className="text-[10px] font-mono text-yellow-700">Vence: {u.fecha_vencimiento}</span>
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-0.5">
        <span className="inline-flex items-center gap-1 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
          <span className="material-symbols-outlined text-[12px]">verified</span>
          Sucursal Activa
        </span>
        <span className="text-[10px] font-mono text-on-surface-variant">
          {u.fecha_vencimiento ? `Vigente hasta ${u.fecha_vencimiento}` : 'Licencia Perpetua'}
        </span>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto w-full space-y-6 sm:space-y-8">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest mb-2">
            <span className="material-symbols-outlined text-xs">
              {isSuperAdmin ? 'shield_person' : 'supervisor_account'}
            </span>
            {isSuperAdmin ? 'Módulo Super Administrador' : `Jefe de Taller • ${miTallerNombre || 'Mi Sede'}`}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-4xl text-primary">manage_accounts</span>
            {isSuperAdmin ? 'Administración de Usuarios' : 'Personal de mi Sucursal'}
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium">
            {isSuperAdmin
              ? 'Gestiona roles, información personal, pertenencia y estado de sucursal, contraseñas e ingreso al portal.'
              : 'Registra usuarios con rol Mecánico para tu taller y administra su acceso operativo.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(prev => !prev)}
          className="w-full md:w-auto justify-center px-6 py-3 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary text-sm font-black tracking-tight active:scale-95 transition-all flex items-center gap-2 shadow-sm"
        >
          <span className="material-symbols-outlined text-lg">{showCreate ? 'close' : 'person_add'}</span>
          {showCreate ? 'Cerrar Registro' : isJefe ? 'Nuevo Mecánico' : 'Nuevo Usuario'}
        </button>
      </div>

      {/* Panel colapsable para dar de alta usuario con validación secuencial */}
      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-primary/20 shadow-md"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-2 border-b border-outline-variant/15">
              <h2 className="text-lg font-black text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">badge</span>
                {isJefe ? 'Registrar Nuevo Mecánico en mi Taller' : 'Registrar Nuevo Usuario'}
              </h2>
              {isJefe && (
                <span className="text-[11px] font-bold text-blue-800 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
                  Rol asignado automáticamente: MECÁNICO • Sede: {miTallerNombre}
                </span>
              )}
            </div>

            <form onSubmit={handleCrearUsuario} noValidate className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  1. Nombre Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Carlos Rojas"
                  value={nuevoForm.nombre_completo}
                  onChange={e => {
                    setNuevoForm({ ...nuevoForm, nombre_completo: sanitizePersonName(e.target.value) })
                    setTouchedCreate(prev => ({ ...prev, nombre_completo: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { touched: touchedCreate.nombre_completo, hasValue: nuevoForm.nombre_completo.length > 0, valid: createNombreCheck.valid }
                  )}
                />
                <FieldFeedback
                  touched={touchedCreate.nombre_completo}
                  hasValue={nuevoForm.nombre_completo.length > 0}
                  valid={createNombreCheck.valid}
                  error={createNombreCheck.error}
                  validText="Nombre válido"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  2. Correo Electrónico *
                </label>
                <input
                  type="email"
                  required
                  disabled={createEmailLocked}
                  placeholder="operador@taller.com"
                  value={nuevoForm.email}
                  onChange={e => {
                    setNuevoForm({ ...nuevoForm, email: sanitizeEmail(e.target.value) })
                    setTouchedCreate(prev => ({ ...prev, email: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { locked: createEmailLocked, touched: touchedCreate.email, hasValue: nuevoForm.email.length > 0, valid: createEmailCheck.valid }
                  )}
                />
                <FieldFeedback
                  locked={createEmailLocked}
                  lockedBy="Nombre Completo"
                  touched={touchedCreate.email}
                  hasValue={nuevoForm.email.length > 0}
                  valid={createEmailCheck.valid}
                  error={createEmailCheck.error}
                  validText="Correo válido"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  3. Contraseña Temporal *
                </label>
                <input
                  type="password"
                  required
                  disabled={createPassLocked}
                  placeholder="Mínimo 6 caracteres"
                  value={nuevoForm.password}
                  onChange={e => {
                    setNuevoForm({ ...nuevoForm, password: e.target.value })
                    setTouchedCreate(prev => ({ ...prev, password: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { locked: createPassLocked, touched: touchedCreate.password, hasValue: nuevoForm.password.length > 0, valid: createPassCheck.valid }
                  )}
                />
                <FieldFeedback
                  locked={createPassLocked}
                  lockedBy="Correo Electrónico"
                  touched={touchedCreate.password}
                  hasValue={nuevoForm.password.length > 0}
                  valid={createPassCheck.valid}
                  error={createPassCheck.error}
                  validText="Clave válida"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  4. Rol del Usuario *
                </label>
                {isJefe ? (
                  <>
                    <select
                      disabled
                      value="mecanico"
                      className="w-full px-3 py-2.5 bg-slate-100 border border-slate-300 rounded-lg text-sm font-black text-slate-700 cursor-not-allowed"
                    >
                      <option value="mecanico">Mecánico (Único permitido)</option>
                    </select>
                    <p className="text-[10px] font-semibold text-slate-500 mt-1">
                      Restringido a rol Mecánico.
                    </p>
                  </>
                ) : (
                  <>
                    <select
                      disabled={createRolLocked}
                      value={nuevoForm.rol}
                      onChange={e => {
                        const nextRol = e.target.value
                        setNuevoForm({
                          ...nuevoForm,
                          rol: nextRol,
                          taller_id: nextRol === 'admin' ? '' : nuevoForm.taller_id
                        })
                        setTouchedCreate(prev => ({ ...prev, rol: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                        { locked: createRolLocked, touched: touchedCreate.rol, hasValue: nuevoForm.rol.length > 0, valid: createRolCheck.valid }
                      )}
                    >
                      <option value="">-- Seleccionar rol --</option>
                      <option value="mecanico">Mecánico</option>
                      <option value="jefe">Jefe de Taller</option>
                      <option value="admin">Super Administrador</option>
                    </select>
                    <FieldFeedback
                      locked={createRolLocked}
                      lockedBy="Contraseña Temporal"
                      touched={touchedCreate.rol}
                      hasValue={nuevoForm.rol.length > 0}
                      valid={createRolCheck.valid}
                      error={createRolCheck.error}
                      validText="Rol seleccionado"
                    />
                  </>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                  5. Sucursal {createNeedsBranch ? '*' : '(Global disponible)'}
                </label>
                <div className="flex gap-2">
                  {isJefe ? (
                    <input
                      type="text"
                      disabled
                      value={miTallerNombre || 'Mi Taller'}
                      className="w-full px-3 py-2.5 bg-slate-100 border border-slate-300 rounded-lg text-sm font-bold text-slate-700 cursor-not-allowed"
                    />
                  ) : (
                    <select
                      disabled={createTallerLocked}
                      value={nuevoForm.taller_id}
                      onChange={e => {
                        setNuevoForm({ ...nuevoForm, taller_id: e.target.value })
                        setTouchedCreate(prev => ({ ...prev, taller_id: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                        { locked: createTallerLocked, touched: touchedCreate.taller_id, hasValue: nuevoForm.taller_id.length > 0 || !createNeedsBranch, valid: createTallerCheck.valid }
                      )}
                    >
                      <option value="">{createNeedsBranch ? '-- Elegir sede --' : '-- Sucursal Global --'}</option>
                      {talleres.map(t => (
                        <option key={t.id} value={t.id}>{t.nombre}</option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={!canCreate}
                    className="px-4 py-2.5 rounded-lg bg-primary text-on-primary font-black text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    {creando ? '...' : 'Crear'}
                  </button>
                </div>
                {!isJefe && (
                  <FieldFeedback
                    locked={createTallerLocked}
                    lockedBy="Rol del Usuario"
                    touched={touchedCreate.taller_id}
                    hasValue={nuevoForm.taller_id.length > 0 || !createNeedsBranch}
                    valid={createTallerCheck.valid}
                    error={createTallerCheck.error}
                    validText={nuevoForm.taller_id ? 'Sucursal asignada' : 'Alcance Global habilitado'}
                  />
                )}
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-slate-700 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Total Usuarios</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-on-surface mt-2">{totalUsuarios}</p>
          <p className="text-xs text-on-surface-variant mt-1">
            {isSuperAdmin ? 'Registrados en la plataforma' : 'Asignados a tu sucursal'}
          </p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-emerald-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Usuarios Activos</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-emerald-700 mt-2">{totalActivos}</p>
          <p className="text-xs text-emerald-700 font-semibold mt-1">Cuentas habilitadas</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-error border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Usuarios Desactivados</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-error mt-2">{totalInactivos}</p>
          <p className="text-xs text-error font-semibold mt-1">Ingreso revocado</p>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border-l-4 border-l-blue-600 border border-outline-variant/10 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Con Ingreso al Portal</p>
          <p className="text-2xl sm:text-3xl font-black font-mono text-blue-700 mt-2">{totalConPortal}</p>
          <p className="text-xs text-on-surface-variant mt-1">Cuenta activa + alcance vigente</p>
        </div>
      </div>

      {/* Barra de Búsqueda y Filtros */}
      <div className={`bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/10 shadow-sm grid grid-cols-1 sm:grid-cols-2 ${isSuperAdmin ? 'xl:grid-cols-5' : 'lg:grid-cols-3'} gap-3`}>
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(sanitizeGeneralText(e.target.value, 60))}
            placeholder="Buscar nombre, correo..."
            className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-medium outline-none focus:border-primary"
          />
        </div>

        <select
          value={filtroRol}
          onChange={e => setFiltroRol(e.target.value)}
          className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
        >
          <option value="todos">Rol: Todos</option>
          {isSuperAdmin && <option value="admin">Super Administrador</option>}
          <option value="jefe">Jefe de Taller</option>
          <option value="mecanico">Mecánico</option>
        </select>

        <select
          value={filtroUsuario}
          onChange={e => setFiltroUsuario(e.target.value as any)}
          className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
        >
          <option value="todos">Estado Usuario: Todos</option>
          <option value="activos">Solo Usuarios Activos</option>
          <option value="inactivos">Solo Usuarios Desactivados</option>
        </select>

        {isSuperAdmin && (
          <>
            <select
              value={filtroSucursalEstado}
              onChange={e => setFiltroSucursalEstado(e.target.value as any)}
              className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
            >
              <option value="todas">Estado Sucursal: Todas</option>
              <option value="activa">Activa o Global</option>
              <option value="inactiva">Sucursal Inactiva / Vencida</option>
              <option value="global">Sucursal Global / Sin Sede</option>
            </select>

            <select
              value={filtroTallerId}
              onChange={e => setFiltroTallerId(e.target.value)}
              className="px-3 py-2.5 bg-surface-container-low border border-outline-variant/20 rounded-lg text-sm font-bold text-on-surface outline-none"
            >
              <option value="todos">Sucursal: Todas</option>
              <option value="sin_sede">Sucursal Global / Sin Sede</option>
              {talleres.map(t => (
                <option key={t.id} value={t.id}>{t.nombre}</option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* Tabla Principal de Usuarios */}
      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-surface-container-high border-b border-outline-variant/10">
            <tr>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Usuario / Información</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Rol Asignado</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Sucursal Perteneciente</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Estado de Sucursal</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Estado Usuario / Portal</th>
              <th className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/10">
            {usuariosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-sm font-bold text-outline">
                  No se encontraron usuarios con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              usuariosFiltrados.map(u => {
                const isSelf = u.id === currentUserId
                const isBusy = actionId === u.id
                const jefeRestricted = isJefe && u.rol !== 'mecanico'
                const isGlobalRole = u.rol === 'admin'

                return (
                  <tr
                    key={u.id}
                    className={`transition-colors ${!u.usuario_activo ? 'bg-error-container/10' : 'hover:bg-surface-container-low'}`}
                  >
                    {/* 1. Usuario / Información */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-on-surface">
                          {u.nombre_completo || u.email}
                        </span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-primary text-on-primary">
                            Tú
                          </span>
                        )}
                        {!u.tiene_perfil && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800">
                            Sin perfil
                          </span>
                        )}
                      </div>
                      {u.nombre_completo && (
                        <p className="text-xs font-semibold text-on-surface-variant mt-0.5 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]">mail</span>
                          {u.email}
                        </p>
                      )}
                      <div className="flex items-center gap-3 flex-wrap mt-1 text-[10px] font-mono text-outline">
                        {u.telefono && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-on-surface-variant">
                            <span className="material-symbols-outlined text-[12px]">call</span>
                            {u.telefono}
                          </span>
                        )}
                        <span>
                          Último acceso:{' '}
                          {u.last_sign_in_at
                            ? new Date(u.last_sign_in_at).toLocaleDateString('es-ES', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : 'Nunca'}
                        </span>
                      </div>
                    </td>

                    {/* 2. Rol */}
                    <td className="px-5 py-4">
                      {renderRolBadge(u.rol)}
                    </td>

                    {/* 3. Sucursal a la que pertenece */}
                    <td className="px-5 py-4">
                      {u.taller_id && u.taller_nombre ? (
                        <div className="flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-sm text-primary">store</span>
                          <span className="text-sm font-bold text-on-surface">{u.taller_nombre}</span>
                          {isSuperAdmin && (
                            <Link
                              href={`/admin/talleres/${u.taller_id}`}
                              title="Abrir ficha de la sucursal"
                              className="text-outline hover:text-primary transition-colors ml-1"
                            >
                              <span className="material-symbols-outlined text-sm">open_in_new</span>
                            </Link>
                          )}
                        </div>
                      ) : isGlobalRole ? (
                        <div className="flex items-center gap-1.5 text-primary font-bold text-sm">
                          <span className="material-symbols-outlined text-sm">public</span>
                          Sucursal Global
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-outline italic">
                          No asignada
                        </span>
                      )}
                    </td>

                    {/* 4. Estado de la Sucursal */}
                    <td className="px-5 py-4">
                      {renderSucursalBadge(u)}
                    </td>

                    {/* 5. Estado del Usuario + Acceso Efectivo al Portal */}
                    <td className="px-5 py-4">
                      <div className="flex flex-col gap-1">
                        {u.usuario_activo ? (
                          <span className="inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800">
                            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                            Usuario Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-error-container text-error">
                            <span className="w-2 h-2 rounded-full bg-error"></span>
                            Usuario Desactivado
                          </span>
                        )}

                        {u.acceso_portal_efectivo ? (
                          <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px]">login</span>
                            Ingreso permitido al portal
                          </span>
                        ) : !u.usuario_activo ? (
                          <span className="text-[10px] font-bold text-error flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px]">block</span>
                            Bloqueado por cuenta inactiva
                          </span>
                        ) : !u.taller_id ? (
                          <span className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px]">warning</span>
                            Requiere sucursal asignada
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px]">warning</span>
                            Bloqueado por sucursal inactiva
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 6. Acciones */}
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={jefeRestricted}
                          onClick={() => openEditModal(u)}
                          title={jefeRestricted ? 'Solo puedes editar cuentas de Mecánicos' : 'Editar información del usuario'}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-surface-container hover:bg-surface-container-highest text-on-surface border border-outline-variant/30 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <span className="material-symbols-outlined text-sm text-primary">edit_square</span>
                          Editar
                        </button>

                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => openPwdModal(u)}
                            title="Cambiar contraseña del usuario (Super Administrador)"
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 border border-amber-500/30 transition-all active:scale-95"
                          >
                            <span className="material-symbols-outlined text-sm">key</span>
                            Clave
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isSelf || isBusy || jefeRestricted}
                          onClick={() => handleTogglePortalAccess(u)}
                          title={
                            isSelf
                              ? 'No puedes desactivar tu propia cuenta actual'
                              : jefeRestricted
                                ? 'Solo puedes activar/desactivar Mecánicos'
                                : ''
                          }
                          className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-black tracking-tight transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${
                            u.usuario_activo
                              ? 'bg-error/10 text-error hover:bg-error hover:text-white border border-error/30'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                          }`}
                        >
                          <span className="material-symbols-outlined text-sm">
                            {isBusy ? 'sync' : u.usuario_activo ? 'person_off' : 'how_to_reg'}
                          </span>
                          {u.usuario_activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* =========================================================
          MODAL 1: EDITAR INFORMACIÓN DEL USUARIO
      ========================================================= */}
      <AnimatePresence>
        {editTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface-container-lowest w-full max-w-lg rounded-2xl border border-outline-variant/20 shadow-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-6 py-4 bg-surface-container-high border-b border-outline-variant/15 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">edit_square</span>
                  <h3 className="text-base sm:text-lg font-black text-on-surface">Editar Información del Usuario</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleGuardarEdicion} noValidate className="p-4 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                    1. Correo Electrónico de Acceso *
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={e => {
                      setEditForm({ ...editForm, email: sanitizeEmail(e.target.value) })
                      setTouchedEdit(prev => ({ ...prev, email: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-medium outline-none transition-all',
                      { touched: touchedEdit.email, hasValue: editForm.email.length > 0, valid: editEmailCheck.valid }
                    )}
                  />
                  <FieldFeedback
                    touched={touchedEdit.email}
                    hasValue={editForm.email.length > 0}
                    valid={editEmailCheck.valid}
                    error={editEmailCheck.error}
                    validText="Correo electrónico válido"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                      2. Rol del Usuario *
                    </label>
                    <select
                      disabled={editRolLocked || editTarget.id === currentUserId || isJefe}
                      value={effectiveEditRol}
                      onChange={e => {
                        const nextRol = e.target.value
                        setEditForm({
                          ...editForm,
                          rol: nextRol,
                          taller_id: nextRol === 'admin' || nextRol === 'soporte' ? editForm.taller_id : editForm.taller_id
                        })
                        setTouchedEdit(prev => ({ ...prev, rol: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                        { locked: editRolLocked || isJefe, touched: touchedEdit.rol, hasValue: effectiveEditRol.length > 0, valid: editRolCheck.valid }
                      )}
                    >
                      <option value="mecanico">Mecánico</option>
                      {isSuperAdmin && <option value="jefe">Jefe de Taller</option>}
                      {isSuperAdmin && <option value="admin">Super Administrador</option>}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                      3. Sucursal Perteneciente {editNeedsBranch ? '*' : '(Global opcional)'}
                    </label>
                    {isJefe ? (
                      <input
                        type="text"
                        disabled
                        value={miTallerNombre || 'Mi Taller'}
                        className="w-full px-3 py-2.5 bg-slate-100 border border-slate-300 rounded-lg text-sm font-bold text-slate-600 cursor-not-allowed"
                      />
                    ) : (
                      <>
                        <select
                          disabled={editTallerLocked}
                          value={editForm.taller_id}
                          onChange={e => {
                            setEditForm({ ...editForm, taller_id: e.target.value })
                            setTouchedEdit(prev => ({ ...prev, taller_id: true }))
                          }}
                          className={getFieldClass(
                            'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                            {
                              locked: editTallerLocked,
                              touched: touchedEdit.taller_id,
                              hasValue: editForm.taller_id.length > 0 || !editNeedsBranch,
                              valid: editTallerCheck.valid
                            }
                          )}
                        >
                          <option value="">{editNeedsBranch ? '-- Seleccionar sucursal --' : '-- Sucursal Global --'}</option>
                          {talleres.map(t => (
                            <option key={t.id} value={t.id}>{t.nombre}</option>
                          ))}
                        </select>
                        <FieldFeedback
                          locked={editTallerLocked}
                          lockedBy="Rol del Usuario"
                          touched={touchedEdit.taller_id}
                          hasValue={editForm.taller_id.length > 0 || !editNeedsBranch}
                          valid={editTallerCheck.valid}
                          error={editTallerCheck.error}
                          validText={editForm.taller_id ? 'Sucursal asignada' : 'Sucursal Global'}
                        />
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                      4. Nombre Completo (Solo Letras)
                    </label>
                    <input
                      type="text"
                      disabled={editNombreLocked}
                      placeholder="Ej: Ricardo Montecinos"
                      value={editForm.nombre_completo}
                      onChange={e => {
                        setEditForm({ ...editForm, nombre_completo: sanitizePersonName(e.target.value) })
                        setTouchedEdit(prev => ({ ...prev, nombre_completo: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                        {
                          locked: editNombreLocked,
                          touched: touchedEdit.nombre_completo,
                          hasValue: editNombreHasVal,
                          valid: editNombreCheck.valid
                        }
                      )}
                    />
                    <FieldFeedback
                      locked={editNombreLocked}
                      lockedBy="Sucursal Perteneciente"
                      touched={touchedEdit.nombre_completo}
                      hasValue={editNombreHasVal}
                      valid={editNombreCheck.valid}
                      error={editNombreCheck.error}
                      validText="Nombre válido"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                      5. Teléfono / WhatsApp (Números)
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      disabled={editTelLocked}
                      placeholder="+59170000000"
                      value={editForm.telefono}
                      onChange={e => {
                        setEditForm({ ...editForm, telefono: sanitizePhone(e.target.value) })
                        setTouchedEdit(prev => ({ ...prev, telefono: true }))
                      }}
                      className={getFieldClass(
                        'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                        {
                          locked: editTelLocked,
                          touched: touchedEdit.telefono,
                          hasValue: editTelHasVal,
                          valid: editTelCheck.valid
                        }
                      )}
                    />
                    <FieldFeedback
                      locked={editTelLocked}
                      lockedBy="Nombre Completo"
                      touched={touchedEdit.telefono}
                      hasValue={editTelHasVal}
                      valid={editTelCheck.valid}
                      error={editTelCheck.error}
                      validText="Teléfono válido"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-container border border-outline-variant/20 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black text-on-surface">Acceso al Portal</p>
                    <p className="text-[11px] text-on-surface-variant">
                      {editForm.is_active ? 'El usuario tiene permitido iniciar sesión.' : 'El usuario tiene bloqueado el ingreso.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={editTarget.id === currentUserId}
                    onClick={() => setEditForm(prev => ({ ...prev, is_active: !prev.is_active }))}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all disabled:opacity-40 ${
                      editForm.is_active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-error text-white'
                    }`}
                  >
                    {editForm.is_active ? 'Activo' : 'Desactivado'}
                  </button>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditTarget(null)}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold text-on-surface-variant hover:bg-surface-container"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!canSaveEdit}
                    className="px-6 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-black tracking-tight disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {savingEdit && <span className="material-symbols-outlined animate-spin text-sm">sync</span>}
                    {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =========================================================
          MODAL 2: CAMBIAR CONTRASEÑA (EXCLUSIVO SUPER ADMINISTRADOR)
      ========================================================= */}
      <AnimatePresence>
        {isSuperAdmin && pwdTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface-container-lowest w-full max-w-md rounded-2xl border border-outline-variant/20 shadow-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-6 py-4 bg-surface-container-high border-b border-outline-variant/15 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-600">key</span>
                  <h3 className="text-base sm:text-lg font-black text-on-surface">Cambiar Contraseña</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPwdTarget(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <form onSubmit={handleGuardarPassword} noValidate className="p-4 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-900">Cuenta Objetivo</p>
                    <p className="text-sm font-bold text-on-surface break-all">{pwdTarget.email}</p>
                  </div>
                  {renderRolBadge(pwdTarget.rol)}
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                    1. Nueva Contraseña *
                  </label>
                  <div className="relative">
                    <input
                      type={showPwdText ? 'text' : 'password'}
                      required
                      placeholder="Mínimo 6 caracteres"
                      value={pwdForm.password}
                      onChange={e => {
                        setPwdForm({ ...pwdForm, password: e.target.value })
                        setTouchedPwd(prev => ({ ...prev, password: true }))
                      }}
                      className={getFieldClass(
                        'w-full pl-3 pr-10 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                        { touched: touchedPwd.password, hasValue: pwdForm.password.length > 0, valid: pwdNewCheck.valid }
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwdText(prev => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-base">
                        {showPwdText ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                  <FieldFeedback
                    touched={touchedPwd.password}
                    hasValue={pwdForm.password.length > 0}
                    valid={pwdNewCheck.valid}
                    error={pwdNewCheck.error}
                    validText="Longitud válida"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">
                    2. Confirmar Nueva Contraseña *
                  </label>
                  <input
                    type={showPwdText ? 'text' : 'password'}
                    required
                    disabled={pwdConfirmLocked}
                    placeholder="Repite la nueva contraseña"
                    value={pwdForm.confirmPassword}
                    onChange={e => {
                      setPwdForm({ ...pwdForm, confirmPassword: e.target.value })
                      setTouchedPwd(prev => ({ ...prev, confirmPassword: true }))
                    }}
                    className={getFieldClass(
                      'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                      {
                        locked: pwdConfirmLocked,
                        touched: touchedPwd.confirmPassword,
                        hasValue: pwdForm.confirmPassword.length > 0,
                        valid: pwdConfirmCheck.valid
                      }
                    )}
                  />
                  <FieldFeedback
                    locked={pwdConfirmLocked}
                    lockedBy="Nueva Contraseña"
                    touched={touchedPwd.confirmPassword}
                    hasValue={pwdForm.confirmPassword.length > 0}
                    valid={pwdConfirmCheck.valid}
                    error={pwdConfirmCheck.error}
                    validText="Las contraseñas coinciden"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setPwdTarget(null)}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold text-on-surface-variant hover:bg-surface-container"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!canSavePwd}
                    className="px-6 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-black tracking-tight disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {savingPwd && <span className="material-symbols-outlined animate-spin text-sm">sync</span>}
                    {savingPwd ? 'Actualizando...' : 'Establecer Contraseña'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

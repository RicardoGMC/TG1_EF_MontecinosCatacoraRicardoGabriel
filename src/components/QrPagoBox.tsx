'use client'

import React, { useState } from 'react'
import imageCompression from 'browser-image-compression'
import Swal from 'sweetalert2'
import { supabase } from '@/lib/supabase'
import { validateImageFile } from '@/lib/validation'

interface QrPagoBoxProps {
  tallerId: string
  tallerNombre?: string
  qrUrl: string | null
  montoCobrar?: number
  canEditQr: boolean
  onQrUpdated: (newUrl: string) => void
}

export default function QrPagoBox({
  tallerId,
  tallerNombre,
  qrUrl,
  montoCobrar,
  canEditQr,
  onQrUpdated
}: QrPagoBoxProps) {
  const [zoomOpen, setZoomOpen] = useState(false)
  const [uploading, setUploading] = useState(false)

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0] || !tallerId) return
    const file = e.target.files[0]
    const check = validateImageFile(file, true, 'La imagen del código QR')
    if (!check.valid) {
      Swal.fire('Imagen inválida', check.error, 'warning')
      return
    }

    setUploading(true)
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.4,
        maxWidthOrHeight: 1000,
        useWebWorker: true
      })
      const fileName = `qr-pagos/qr-${tallerId}-${Date.now()}.jpg`
      const { error: upErr } = await supabase.storage
        .from('evidencias_autos')
        .upload(fileName, compressed, { contentType: compressed.type })

      if (upErr) throw upErr

      const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(fileName)

      const { error: rpcErr } = await supabase.rpc('actualizar_qr_pago_taller', {
        p_taller_id: tallerId,
        p_qr_url: publicUrl
      })
      if (rpcErr) throw rpcErr

      onQrUpdated(publicUrl)
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Código QR del taller actualizado.',
        showConfirmButton: false,
        timer: 2200
      })
    } catch (err: any) {
      Swal.fire('Error al subir QR', err.message || 'No se pudo guardar el código QR.', 'error')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <>
      <div className="p-3.5 rounded-xl bg-white border border-indigo-200 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-indigo-900">
            <span className="material-symbols-outlined text-base">qr_code_2</span>
            <span className="text-xs font-black uppercase tracking-wider">Código QR del Taller</span>
          </div>

          {canEditQr && (
            <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-colors">
              <span className="material-symbols-outlined text-[13px]">upload</span>
              {uploading ? 'Subiendo...' : qrUrl ? 'Cambiar QR' : 'Subir QR'}
              <input
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={handleUploadQr}
                className="hidden"
              />
            </label>
          )}
        </div>

        {qrUrl ? (
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="w-24 h-24 sm:w-20 sm:h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0 hover:scale-105 transition-transform overflow-hidden"
              title="Clic para ampliar QR"
            >
              <img src={qrUrl} alt="QR de Pago" className="w-full h-full object-contain" />
            </button>
            <div className="w-full sm:flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
              {typeof montoCobrar === 'number' && montoCobrar > 0 && (
                <p className="text-xs font-bold text-slate-700">
                  Monto a transferir:{' '}
                  <strong className="font-mono font-black text-indigo-800">
                    Bs. {montoCobrar.toFixed(2)}
                  </strong>
                </p>
              )}
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-sm">fullscreen</span>
                Mostrar QR en Pantalla
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center py-3 px-2 bg-slate-50 rounded-lg border border-dashed border-slate-300">
            <p className="text-xs font-bold text-slate-600">
              Este taller aún no tiene una imagen QR cargada.
            </p>
            {canEditQr ? (
              <p className="text-[10px] text-slate-500 mt-0.5">
                Usa el botón «Subir QR» de arriba para registrar el QR bancario de cobros.
              </p>
            ) : (
              <p className="text-[10px] text-slate-500 mt-0.5">
                Solicita al Jefe de Taller o Administrador cargar el QR de la sucursal.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Modal Pantalla Ampliada para Escaneo del Cliente */}
      {zoomOpen && qrUrl && (
        <div
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 text-center space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="text-left">
                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-700">
                  Pago por Transferencia QR
                </p>
                <h3 className="text-lg font-black text-slate-900">
                  {tallerNombre || 'Sucursal Mecánico Pro'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="bg-white p-3 rounded-2xl border-2 border-indigo-100 shadow-inner mx-auto">
              <img
                src={qrUrl}
                alt="Código QR para escanear"
                className="w-52 h-52 sm:w-64 sm:h-64 mx-auto object-contain"
              />
            </div>

            {typeof montoCobrar === 'number' && montoCobrar > 0 && (
              <div className="bg-indigo-50 rounded-xl p-3 border border-indigo-200">
                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-700">
                  Importe Exacto a Pagar
                </p>
                <p className="text-3xl font-mono font-black text-indigo-900 mt-0.5">
                  Bs. {montoCobrar.toFixed(2)}
                </p>
              </div>
            )}

            <p className="text-[11px] text-slate-500 font-medium">
              Escanea el código desde tu aplicación bancaria y confirma el comprobante en recepción.
            </p>

            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider"
            >
              Cerrar Vista QR
            </button>
          </div>
        </div>
      )}
    </>
  )
}

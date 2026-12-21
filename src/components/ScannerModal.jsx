import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { playDetectBeep } from '../utils/feedbackSound'

const READER_ID = 'bg-barcode-reader'

const FORMATS_TO_SUPPORT = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128
]

export default function ScannerModal({ isOpen, onScan, onClose }) {
  // idle = camera not asked for yet, starting = permission + stream, active = scanning
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const qrRef = useRef(null)
  const decodedRef = useRef(false)

  const stopScanner = useCallback(() => {
    const qr = qrRef.current
    qrRef.current = null
    if (!qr) return
    Promise.resolve()
      .then(() => qr.stop())
      .catch(() => {})
      .then(() => {
        try {
          qr.clear()
        } catch (_) {}
      })
  }, [])

  // Reset everything when the modal closes
  useEffect(() => {
    if (isOpen) return
    stopScanner()
    decodedRef.current = false
    setStatus('idle')
    setError('')
  }, [isOpen, stopScanner])

  // Clean up the camera on unmount
  useEffect(() => stopScanner, [stopScanner])

  const startScan = async () => {
    if (qrRef.current) return
    setStatus('starting')
    setError('')
    decodedRef.current = false
    try {
      const qr = new Html5Qrcode(READER_ID)
      qrRef.current = qr
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 140 }, formatsToSupport: FORMATS_TO_SUPPORT },
        (decodedText) => {
          if (decodedRef.current) return
          decodedRef.current = true
          playDetectBeep('success')
          stopScanner()
          onScan?.(decodedText)
          onClose?.()
        },
        () => {}
      )
      setStatus('active')
    } catch (err) {
      stopScanner()
      setStatus('error')
      setError(err?.message || 'Camera unavailable.')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-app/80 backdrop-blur-sm z-50" id="scanner-modal">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md max-h-[80vh] overflow-y-auto bg-panel rounded-lg p-6 shadow-xl">
        <h3 className="text-accent-bright font-bold mb-4 text-center">
          {status === 'active' ? 'Scanning…' : 'Scan barcode'}
        </h3>

        <div id={READER_ID} className="w-full min-h-[180px] rounded-lg bg-app overflow-hidden" />

        {status === 'error' && (
          <p className="text-center text-sm text-red-400 mt-3">{error}</p>
        )}

        {status !== 'active' && (
          <button
            onClick={startScan}
            className="mt-4 w-full bg-accent text-on-accent py-2 rounded hover:bg-accent-deep text-sm font-medium"
          >
            {status === 'starting' ? 'Starting camera…' : 'Scan Barcode'}
          </button>
        )}

        <button
          onClick={onClose}
          className="mt-4 w-full bg-edge text-ink py-2 rounded hover:bg-edge/70 text-sm font-medium"
        >
          Close
        </button>
      </div>
    </div>
  )
}

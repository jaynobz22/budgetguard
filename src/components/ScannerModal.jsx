import React, { useState, useEffect, useRef } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { playDetectBeep } from '../utils/feedbackSound'

export default function ScannerModal({ isOpen, onScan, onClose }) {
  const [cameraActive, setCameraActive] = useState(false)
  const [barcode, setBarcode] = useState('')
  const decodedRef = useRef(false)
  const qrRef = useRef(null)

  const handleScan = (text) => {
    setBarcode(text)
    onScan?.(text)
    onClose?.()
  }

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false)
      decodedRef.current = false
      return
    }

    decodedRef.current = false
    ;(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        })
        setCameraActive(true)

        const qr = new Html5Qrcode('bg-barcode-reader')
        qrRef.current = qr

        const onDecoded = (decodedText) => {
          if (decodedRef.current) return
          decodedRef.current = true
          playDetectBeep('success')
          qr.stop()
            .then(() => {
              qr.clear()
              qrRef.current = null
            })
            .finally(() => {
              setBarcode(decodedText)
              onScan?.(decodedText)
              onClose?.()
            })
        }

        const formatsToSupport = [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128
        ]

        qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 140 }, formatsToSupport },
          onDecoded,
          () => {}
        )
      } catch (err) {
        alert('Camera permission denied or unavailable: ' + err.message)
      }
    })()

    return () => {
      if (qrRef.current) {
        qrRef.current.stop().then(() => qrRef.current.clear())
        qrRef.current = null
      }
      setCameraActive(false)
      decodedRef.current = false
    }
  }, [isOpen, onScan, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-emerald-900/60 backdrop-blur-sm z-50" id="scanner-modal">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md max-h-80 bg-white rounded-lg p-6 shadow-xl">
        <h3 className="text-emerald-700 font-bold mb-4 text-center">
          {cameraActive ? 'Camera Active' : 'Scanner Modal'}
        </h3>
        {cameraActive ? (
          <p className="text-center text-sm text-gray-500">
            Rear camera active. Present barcode in front of camera.
          </p>
        ) : (
          <p className="text-center text-sm text-gray-500">
            Press button to request rear-camera permission.
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <button
            onClick={() => setCameraActive(true)}
            className="flex-1 bg-emerald-600 text-white py-2 rounded hover:bg-emerald-700 text-sm font-medium"
          >
            Scan Barcode
          </button>
          {cameraActive && (
            <button
              onClick={() => handleScan(barcode || '123456789012')}
              className="flex-1 bg-amber-500 text-white py-2 rounded hover:bg-amber-600 text-sm font-medium"
            >
              Submit
            </button>
          )}
        </div>
        <button
          onClick={onClose}
          className="mt-4 w-full bg-slate-200 text-slate-700 py-2 rounded hover:bg-slate-300 text-sm font-medium"
        >
          I-close
        </button>
      </div>
    </div>
  )
}


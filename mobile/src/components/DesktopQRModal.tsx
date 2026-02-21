import { X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { DeviceMobile } from '@phosphor-icons/react'

interface DesktopQRModalProps {
  isOpen: boolean
  onClose: () => void
  title?: string
  subtitle?: string
}

export default function DesktopQRModal({
  isOpen,
  onClose,
  title = 'Continue on your phone',
  subtitle = 'MemryBox uses your camera to scan objects — grab your phone to get started.'
}: DesktopQRModalProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl max-w-md w-full shadow-overlay overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Purple accent strip */}
        <div className="h-1.5 bg-gradient-to-r from-violet-400 via-violet-500 to-violet-600" />

        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 hover:bg-warm-100 rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5 text-warm-400" />
        </button>

        <div className="px-8 pt-8 pb-10 text-center">
          {/* Icon */}
          <div className="w-16 h-16 bg-violet-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <DeviceMobile className="w-8 h-8 text-violet-600" weight="duotone" />
          </div>

          {/* Title */}
          <h2 className="text-2xl font-bold text-warm-800 mb-2 font-serif">
            {title}
          </h2>
          <p className="text-warm-500 text-sm mb-8 max-w-xs mx-auto leading-relaxed">
            {subtitle}
          </p>

          {/* QR Code */}
          <div className="bg-warm-50 p-6 rounded-2xl inline-block border border-warm-100 mb-4">
            <QRCodeSVG
              value="https://memrybox.co"
              size={180}
              level="M"
              bgColor="#FFFFFE"
              fgColor="#1F1D1B"
              includeMargin={false}
            />
          </div>

          <p className="text-xs text-warm-400 mb-6">
            Scan with your phone's camera
          </p>

          {/* Divider */}
          <div className="flex items-center gap-4 mb-5">
            <div className="flex-1 h-px bg-warm-200" />
            <span className="text-xs text-warm-400">or visit</span>
            <div className="flex-1 h-px bg-warm-200" />
          </div>

          {/* Manual URL */}
          <div className="inline-flex items-center gap-2 bg-violet-50 px-5 py-2.5 rounded-xl border border-violet-100">
            <span className="text-violet-700 font-semibold text-sm">memrybox.co</span>
          </div>
        </div>
      </div>
    </div>
  )
}

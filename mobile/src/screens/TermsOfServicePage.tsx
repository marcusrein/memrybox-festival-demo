export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="mb-8">
          <a href="/" className="inline-flex items-center gap-2 text-violet-600 hover:text-violet-700 mb-6">
            <span className="text-xl">🎁</span>
            <span className="text-xl font-semibold">MemryBox</span>
          </a>
          <h1 className="text-3xl font-bold text-gray-900 mt-4">Terms of Service</h1>
          <p className="text-sm text-gray-500 mt-2">Last updated: December 2025</p>
        </div>

        {/* Content */}
        <div className="prose prose-lg max-w-none">
          <h2>1. Acceptance of Terms</h2>
          <p>By accessing or using MemryBox ("the Service"), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use the Service.</p>

          <h2>2. Description of Service</h2>
          <p>MemryBox is a digital memory preservation platform that allows users to attach digital memories (photos, videos, audio, and text) to physical objects using AI-powered object recognition technology.</p>

          <h2>3. User Accounts</h2>
          <p>You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You must be at least 13 years old to use this Service.</p>

          <h2>4. User Content</h2>
          <p>You retain ownership of all content you upload to MemryBox. By uploading content, you grant us a limited license to store, process, and display your content solely for the purpose of providing the Service. We do not claim ownership of your memories.</p>

          <h2>5. Acceptable Use</h2>
          <p>You agree not to upload content that is illegal, harmful, threatening, abusive, defamatory, or otherwise objectionable. We reserve the right to remove content that violates these terms.</p>

          <h2>6. Privacy</h2>
          <p>Your privacy is important to us. Please review our <a href="/privacy" className="text-violet-600 hover:underline">Privacy Policy</a> to understand how we collect, use, and protect your information.</p>

          <h2>7. Data Storage</h2>
          <p>We use industry-standard encryption to protect your memories. Your content is stored securely in the cloud with redundant backups. We commit to preserving your memories for as long as your account remains active.</p>

          <h2>8. Limitation of Liability</h2>
          <p>MemryBox is provided "as is" without warranties of any kind. We are not liable for any indirect, incidental, or consequential damages arising from your use of the Service.</p>

          <h2>9. Changes to Terms</h2>
          <p>We may update these terms from time to time. We will notify you of significant changes via email or through the Service. Continued use after changes constitutes acceptance.</p>

          <h2>10. Contact</h2>
          <p>For questions about these Terms, please DM us on Instagram <a href="https://ig.me/m/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline">@MemryBoxCo</a></p>
        </div>

        {/* Footer */}
        <div className="mt-12 pt-6 border-t border-gray-200 text-center text-sm text-gray-500">
          <p>
            <a href="/" className="text-violet-600 hover:underline">Home</a> |{' '}
            <a href="/terms" className="text-violet-600 hover:underline">Terms of Service</a> |{' '}
            <a href="/privacy" className="text-violet-600 hover:underline">Privacy Policy</a>
          </p>
        </div>
      </div>
    </div>
  )
}

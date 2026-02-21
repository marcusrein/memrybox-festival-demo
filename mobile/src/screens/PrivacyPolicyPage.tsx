export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="mb-8">
          <a href="/" className="inline-flex items-center gap-2 text-violet-600 hover:text-violet-700 mb-6">
            <span className="text-xl">🎁</span>
            <span className="text-xl font-semibold">MemryBox</span>
          </a>
          <h1 className="text-3xl font-bold text-gray-900 mt-4">Privacy Policy</h1>
          <p className="text-sm text-gray-500 mt-2">Last updated: December 2025</p>
        </div>

        {/* Content */}
        <div className="prose prose-lg max-w-none">
          <h2>1. Information We Collect</h2>
          <p><strong>Account Information:</strong> Email address, name (optional), and wallet address for authentication.</p>
          <p><strong>Content:</strong> Photos, videos, audio recordings, and text that you upload to create memories.</p>
          <p><strong>Object Data:</strong> Images of physical objects you register for object recognition.</p>
          <p><strong>Usage Data:</strong> Information about how you interact with our Service, including access times and features used.</p>

          <h2>2. How We Use Your Information</h2>
          <p>We use your information to:</p>
          <ul>
            <li>Provide and improve the MemryBox service</li>
            <li>Process object recognition to link memories to physical items</li>
            <li>Send you important notifications about your account and MemryBoxes</li>
            <li>Respond to your support requests</li>
          </ul>

          <h2>3. Data Storage & Security</h2>
          <p>Your memories are encrypted at rest and in transit. We use secure cloud storage with geographic redundancy to ensure your memories are safe and accessible.</p>

          <h2>4. Data Sharing</h2>
          <p>We do not sell your personal information. We only share data with:</p>
          <ul>
            <li>Service providers who help us operate (cloud storage, AI processing)</li>
            <li>Recipients you explicitly choose to share MemryBoxes with</li>
            <li>Law enforcement when required by law</li>
          </ul>

          <h2>5. Your Rights</h2>
          <p>You have the right to:</p>
          <ul>
            <li>Access and download your data</li>
            <li>Delete your account and associated data</li>
            <li>Opt out of non-essential communications</li>
          </ul>

          <h2>6. Children's Privacy</h2>
          <p>MemryBox is not intended for children under 13. We do not knowingly collect information from children under 13.</p>

          <h2>7. Contact Us</h2>
          <p>For privacy-related questions, DM us on Instagram <a href="https://ig.me/m/MemryBoxCo" target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline">@MemryBoxCo</a></p>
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

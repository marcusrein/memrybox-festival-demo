import { ObjectMatch } from '../utils/objectDetection'

interface ObjectMatchListProps {
  matches: ObjectMatch[]
  onSelectMatch: (match: ObjectMatch) => void
}

export default function ObjectMatchList({ matches, onSelectMatch }: ObjectMatchListProps) {
  if (matches.length === 0) {
    return (
      <div className="absolute bottom-24 left-4 right-4 z-20">
        <div className="bg-gray-800/90 backdrop-blur-md rounded-2xl p-6 text-center">
          <div className="text-4xl mb-2">🔍</div>
          <p className="text-white font-semibold">No objects detected</p>
          <p className="text-gray-300 text-sm mt-1">
            Try moving closer or adjusting lighting
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="absolute bottom-24 left-4 right-4 z-20 max-h-96 overflow-y-auto">
      <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-gray-800 font-semibold text-lg">
            {matches.length} {matches.length === 1 ? 'Match' : 'Matches'} Found
          </h3>
          <span className="text-emerald-600 text-sm font-medium">
            Tap to open
          </span>
        </div>

        {matches.map((match, index) => (
          <button
            key={`${match.objectId}-${index}`}
            onClick={() => onSelectMatch(match)}
            className="w-full bg-white hover:bg-gray-50 active:bg-gray-100 active:scale-[0.98] rounded-xl p-4 shadow border border-gray-200 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex-1 text-left">
                <h4 className="text-gray-900 font-semibold text-base">
                  {match.objectName}
                </h4>
                <p className="text-gray-500 text-sm mt-0.5">
                  {match.objectId.substring(0, 12)}...
                </p>
              </div>

              <div className="flex items-center space-x-3 ml-4">
                {/* Confidence badge */}
                <div className="flex flex-col items-end">
                  <span
                    className={`
                      inline-block px-3 py-1 rounded-full text-sm font-bold
                      ${match.confidencePercent >= 70
                        ? 'bg-emerald-100 text-emerald-700'
                        : match.confidencePercent >= 50
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-orange-100 text-orange-700'
                      }
                    `}
                  >
                    {match.confidencePercent}%
                  </span>
                  <span className="text-gray-400 text-xs mt-1">confidence</span>
                </div>

                {/* Arrow icon */}
                <svg
                  className="w-6 h-6 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </div>
            </div>

            {/* Confidence bar */}
            <div className="mt-3 w-full bg-gray-200 rounded-full h-2 overflow-hidden">
              <div
                className={`
                  h-full rounded-full transition-all duration-300
                  ${match.confidencePercent >= 70
                    ? 'bg-emerald-500'
                    : match.confidencePercent >= 50
                    ? 'bg-yellow-500'
                    : 'bg-orange-500'
                  }
                `}
                style={{ width: `${match.confidencePercent}%` }}
              ></div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

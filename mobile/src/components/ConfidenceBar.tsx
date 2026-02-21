/**
 * ConfidenceBar - Visual progress bar for object detection confidence
 * Shows how close the detection is to the required threshold
 *
 * Used in:
 * - Test Mode: Full display with labels and status message
 * - Explore Mode: Compact inline display in results list
 */

interface ConfidenceBarProps {
  confidence: number;  // 0-1 (e.g., 0.269 for 26.9%)
  threshold: number;   // 0-1 (e.g., 0.30 for 30%)
  showLabels?: boolean; // Show percentage labels (default true)
  compact?: boolean;    // Compact inline mode for results list (default false)
}

export function ConfidenceBar({
  confidence,
  threshold,
  showLabels = true,
  compact = false
}: ConfidenceBarProps) {
  const percentage = Math.round(confidence * 100);
  const thresholdPct = Math.round(threshold * 100);
  const percentageOfThreshold = threshold > 0 ? Math.round((confidence / threshold) * 100) : 0;

  // Determine color based on how close to threshold
  // Green: at or above threshold (success)
  // Amber: within 80% of threshold (almost there!)
  // Red: below 80% of threshold (needs work)
  const isSuccess = confidence >= threshold;
  const isClose = confidence >= threshold * 0.8;

  const getBarColor = () => {
    if (isSuccess) return 'bg-green-500';
    if (isClose) return 'bg-amber-500';
    return 'bg-red-400';
  };

  const getMessage = () => {
    if (isSuccess) return 'Detection successful!';
    if (percentageOfThreshold >= 90) return 'Almost there!';
    if (percentageOfThreshold >= 70) return 'Getting closer...';
    if (percentageOfThreshold >= 50) return 'Keep trying';
    if (percentage > 0) return 'Object detected faintly';
    return 'Object not detected';
  };

  // Compact mode: Single-line inline display for results list
  if (compact) {
    return (
      <div className="flex items-center gap-2 w-full">
        {/* Compact progress bar */}
        <div className="relative flex-1 h-2 bg-warm-200 rounded-full overflow-hidden">
          {/* Confidence fill */}
          <div
            className={`absolute left-0 top-0 h-full rounded-full transition-all duration-300 ${getBarColor()}`}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          />
          {/* Threshold marker */}
          <div
            className="absolute top-0 h-full w-0.5 bg-green-700"
            style={{ left: `${thresholdPct}%` }}
          />
        </div>
        {/* Inline percentage */}
        <span className={`text-xs font-medium whitespace-nowrap ${isSuccess ? 'text-green-600' : isClose ? 'text-amber-600' : 'text-warm-500'}`}>
          {percentage}%
        </span>
      </div>
    );
  }

  // Full mode: Standard display with labels and status message
  return (
    <div className="w-full space-y-2">
      {showLabels && (
        <div className="flex justify-between items-center text-sm">
          <span className={`font-medium ${isSuccess ? 'text-green-600' : isClose ? 'text-amber-600' : 'text-warm-600'}`}>
            Detection: {percentage}%
          </span>
          <span className="text-warm-500">
            (need {thresholdPct}%)
          </span>
        </div>
      )}

      {/* Progress bar container */}
      <div className="relative h-3 bg-warm-200 rounded-full overflow-hidden">
        {/* Confidence fill */}
        <div
          className={`absolute left-0 top-0 h-full rounded-full transition-all duration-300 ${getBarColor()}`}
          style={{ width: `${Math.min(percentage, 100)}%` }}
        />

        {/* Threshold marker */}
        <div
          className="absolute top-0 h-full w-0.5 bg-green-700"
          style={{ left: `${thresholdPct}%` }}
          title={`Threshold: ${thresholdPct}%`}
        />
      </div>

      {/* Status message */}
      <p className={`text-sm text-center ${isSuccess ? 'text-green-600' : isClose ? 'text-amber-600' : 'text-warm-500'}`}>
        {getMessage()}
      </p>
    </div>
  );
}

export default ConfidenceBar;

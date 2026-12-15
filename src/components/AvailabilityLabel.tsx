import { AlertCircle, Check, XCircle } from 'lucide-react';
import type { AvailabilityInfo } from '../utils/pricing';

interface AvailabilityLabelProps {
  availability: AvailabilityInfo;
  showInStock?: boolean;
  className?: string;
}

export function AvailabilityLabel({
  availability,
  showInStock = true,
  className = '',
}: AvailabilityLabelProps) {
  if (availability.status === 'in_stock' && !showInStock) {
    return null;
  }

  if (availability.status === 'out_of_stock') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#881337] ${className}`}
      >
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{availability.label}</span>
      </span>
    );
  }

  if (availability.status === 'low_stock') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] tabular-nums ${className}`}
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{availability.label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] ${className}`}
    >
      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{availability.label}</span>
    </span>
  );
}

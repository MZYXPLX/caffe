import { CAFE_STATUS_LABELS, type CafeStatusValue } from '@/lib/validation/cafe';

export function StatusChip({ status }: { status: CafeStatusValue }) {
  return <span className={`chip ${status}`}>{CAFE_STATUS_LABELS[status]}</span>;
}

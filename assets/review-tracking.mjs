const versionOrder = new Intl.Collator('en', { numeric: true });

export function reviewStatusOf(review) {
  return review.triage_status || (review.resolved ? 'fixed' : 'new');
}

export function statusBadge(review) {
  switch (reviewStatusOf(review)) {
    case 'in_progress': return ['🔧 수정중', 'in-progress'];
    case 'fixed': return [`✅ ${review.fixed_in_version?.trim() || '반영됨'} 수정 완료`, 'resolved'];
    case 'wontfix': return ['⏸️ 보류', 't-muted'];
    default: return ['📥 접수됨', 'received'];
  }
}

export function versionRatings(entries = []) {
  return [...entries].sort((a, b) => versionOrder.compare(a.version, b.version));
}

export function ratingDelta(previous, current) {
  const tenths = rating => Math.round(Number(rating).toFixed(1) * 10);
  const delta = tenths(current) - tenths(previous);
  const magnitude = (Math.abs(delta) / 10).toFixed(1);
  if (delta > 0) return [`+${magnitude}↑`, 'resolved'];
  if (delta < 0) return [`−${magnitude}↓`, 'rating-down'];
  return ['0.0', 't-muted'];
}

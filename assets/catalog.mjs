export const stages = {
  prototype: '🧪 프로토타입',
  revising: '🔧 피드백 수정중',
  release_candidate: '✅ 출시 후보',
  live: '🚀 정식 출시',
};

const filterFields = ['devMonth', 'genre', 'playStyle', 'stage'];

export function selectGames(games, filters, summaries = {}) {
  const words = (filters.query || '').normalize('NFC').toLowerCase().trim().split(/\s+/);
  const matches = games.filter(game => {
    if (filterFields.some(field => filters[field] && filters[field] !== game[field])) return false;
    const searchable = [game.title, game.genre, game.genreDetail, game.summary, ...game.howto]
      .join(' ').normalize('NFC').toLowerCase();
    return words.every(word => searchable.includes(word));
  });

  const byDate = (a, b) => b.devDate.localeCompare(a.devDate);
  const byReview = key => (a, b) =>
    (summaries[b.slug]?.[key] ?? 0) - (summaries[a.slug]?.[key] ?? 0) || byDate(a, b);
  const sorters = {
    oldest: (a, b) => byDate(b, a),
    rating: byReview('avg_rating'),
    reviews: byReview('review_count'),
  };

  return matches.sort(sorters[filters.sort] || byDate);
}

export function ratingText(summary) {
  if (!summary?.review_count) return '⭐ 첫 평가 대기 중';
  const { avg_rating, review_count, open_count } = summary;
  return `⭐ ${Number(avg_rating).toFixed(1)} (리뷰 ${review_count}건 · 미해결 ${open_count})`;
}

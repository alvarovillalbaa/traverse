export function markReviewed() {
  return { state: 'reviewed' };
}

export function checklist() {
  const events: string[] = [];
  let item = { state: 'pending' };
  return {
    events,
    review() {
      if (item.state === 'pending') events.push('reviewed');
      item = markReviewed();
      return item;
    },
  };
}

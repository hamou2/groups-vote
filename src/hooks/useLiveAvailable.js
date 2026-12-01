import usePollState from '@/hooks/usePollState';

const DAY_MS = 24 * 60 * 60 * 1000;

// The live tab only earns a place in the menu while there is something to watch:
// a running poll, or one that starts within the coming day.
export default function useLiveAvailable() {
  const { state } = usePollState();
  const polls = (state && state.polls) || [];
  const now = Date.now();

  return polls.some((poll) => {
    if (!poll.results_public || poll.can_view === false) return false;
    if (poll.status === 'active') return true;
    const start = Date.parse(poll.start_at);
    return poll.status === 'scheduled' && Number.isFinite(start) && start - now <= DAY_MS;
  });
}
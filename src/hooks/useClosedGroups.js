import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

// Groups whose admin closed registration: they show as complete in the sign-up form.
export default function useClosedGroups() {
  const [closedGroups, setClosedGroups] = useState([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api.pollState({});
        if (active && data && Array.isArray(data.closed_groups)) {
          setClosedGroups(data.closed_groups);
        }
      } catch (error) {
        /* the form still works, it just shows every group as open */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return closedGroups;
}
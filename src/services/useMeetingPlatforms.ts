import { useEffect, useState } from 'react';
import { adminApi } from './apiClient';

export function useMeetingPlatforms() {
  const [platforms, setPlatforms] = useState(['Zoom', 'Microsoft Teams', 'Google Meet']);
  useEffect(() => {
    let active = true;
    adminApi.getIntegrationsStatus().then(({ meetingPlatforms }) => {
      if (active) setPlatforms(meetingPlatforms.filter(app => !app.custom || app.configured).map(app => app.platform));
    }).catch(() => { /* Keep built-in manual link options available offline. */ });
    return () => { active = false; };
  }, []);
  return platforms;
}

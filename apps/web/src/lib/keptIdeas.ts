import { forgetIdeas, restoreIdeas } from './backups';

/** The AI's ideas live as long as the tab, also when a phone unloads it behind Google Maps. */
const KEY = 'nislope:ideas';

const inTab = <T>(use: (tab: Storage) => T): T | null => {
  try {
    return use(sessionStorage);
  } catch {
    // storage is off or full: they last until the page is left
    return null;
  }
};

restoreIdeas(
  inTab((tab) => tab.getItem(KEY)),
  (text) => inTab((tab) => tab.setItem(KEY, text)),
);

export { forgetIdeas };

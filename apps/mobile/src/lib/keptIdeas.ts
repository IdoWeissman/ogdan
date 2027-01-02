import { readPref, writePref } from './devicePrefs';
import { forgetIdeas, restoreIdeas } from './shared';

/** The AI's ideas outlive the app, which a phone may close behind Google Maps. */
const KEY = 'ai-ideas';

void readPref(KEY).then((text) =>
  restoreIdeas(text, (next) => {
    // can't be kept: they last until the app is closed
    writePref(KEY, next).catch(() => undefined);
  }),
);

export { forgetIdeas };

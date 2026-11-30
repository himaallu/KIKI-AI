// Shapes a users row for the frontend, adding the onboarding step and speech codes.
import { langCode, pairKey } from './languages.js';

import { stepFor as onboardingStep } from './learner.js';
export { onboardingStep };

export function publicUser(user) {
  if (!user) return null;
  return {
    ...user,
    onboarded: Boolean(user.onboarded),
    step: onboardingStep(user),
    pair: pairKey(user.mother_tongue, user.target_lang),
    motherCode: langCode(user.mother_tongue),
    targetCode: langCode(user.target_lang),
  };
}

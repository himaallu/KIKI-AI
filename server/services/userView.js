// Shapes a users row for the frontend, adding the onboarding step and speech codes.
import { langCode, pairKey } from './languages.js';

export function onboardingStep(user) {
  if (!user.target_lang) return 'language';
  if (!user.goal) return 'goal';
  return 'ready';
}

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

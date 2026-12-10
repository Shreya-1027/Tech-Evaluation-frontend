import { User } from '../types';

const PROFILE_STORAGE_KEY = 'sylvaeval_user_profiles';

export type EditableProfile = Pick<User, 'name' | 'phone' | 'timezone' | 'avatarInitials'>;

function isEditableProfile(value: unknown): value is EditableProfile {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const profile = value as Record<string, unknown>;
  return (
    typeof profile.name === 'string' &&
    typeof profile.phone === 'string' &&
    typeof profile.timezone === 'string' &&
    typeof profile.avatarInitials === 'string'
  );
}

function readProfiles(): Record<string, EditableProfile> {
  const storedProfiles = localStorage.getItem(PROFILE_STORAGE_KEY);
  if (!storedProfiles) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(storedProfiles);
  } catch {
    throw new Error('Saved profile information could not be read. Please try again or contact support.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved profile information has an invalid format.');
  }

  return Object.fromEntries(
    Object.entries(parsed).filter((entry): entry is [string, EditableProfile] => isEditableProfile(entry[1]))
  );
}

export function getUserWithSavedProfile(user: User): User {
  try {
    const savedProfile = readProfiles()[user.id];
    return savedProfile ? { ...user, ...savedProfile } : user;
  } catch (error) {
    console.error('Unable to load saved profile information.', error);
    return user;
  }
}

export function saveUserProfile(userId: string, profile: EditableProfile): void {
  const profiles = readProfiles();
  profiles[userId] = profile;
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profiles));
}

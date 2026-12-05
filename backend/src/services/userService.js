import {
  getUserSettings,
  upsertUserSettings,
} from "../db/repositories/userSettingsRepository.js";

export async function fetchUserSettings(uid) {
  return getUserSettings(uid);
}

export async function patchUserSettings(uid, patch) {
  return upsertUserSettings(uid, patch);
}

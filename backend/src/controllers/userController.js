import { fetchUserSettings, patchUserSettings } from "../services/userService.js";
import { updateUserProfile } from "../services/authService.js";

export async function getSettings(req, res) {
  const settings = await fetchUserSettings(req.user.uid);
  res.json({
    success: true,
    data: settings,
  });
}

export async function updateSettings(req, res) {
  const settings = await patchUserSettings(req.user.uid, req.validatedBody);
  res.json({
    success: true,
    data: settings,
  });
}

export async function getProfile(req, res) {
  res.json({
    success: true,
    data: req.user,
  });
}

export async function updateProfile(req, res) {
  const user = await updateUserProfile(req.user.uid, req.validatedBody);
  res.json({
    success: true,
    data: user,
  });
}

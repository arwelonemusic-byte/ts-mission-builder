# TS_WebSpikeSmoothCam — smooth Armavision camera

`node generator/generate.mjs --smoothcam` = the default mission + the "VRT Smooth Camera" addon
(`66B52E4F5BA970BC`, client-side Photo-mode smooth mouse-look via the "Toggle Smooth Camera"
toolbar button) as an extra dependency, plus every file in this folder copied into the addon
verbatim (`*.md` excluded). Built 2026-09-27, tuned by user playtest in Workbench.

## What each file does

- `Prefabs/Editor/Camera/ManualCameraPhoto.et(.meta)` — override of the Photo-mode camera
  (vanilla GUID `{127C64F4E93A82BC}`), the SAME prefab VRT overrides to add its component.
  Two addons' overrides of one prefab LAYER (playtest: smooth mouse-look + our changes both work).
- `Configs/Editor/AttributeLists/Photo.conf(.meta)` — override of the Photo-mode attribute list
  (`{C88689947D3F1FCF}`), appends the "Smooth Camera" sliders (`TS_SmoothCamEditorAttribute`).
- `Configs/Editor/AttributeCategories/TS_SmoothCamera.conf(.meta)` — the tab (priority 5 →
  after the vanilla priority-10 tabs; categories sort descending).
- `scripts/Game/Camera/*.c` — the components below + the tab's attribute class and the
  session store (`TS_SmoothCamSettings`, statics re-applied on camera init because Photo mode
  re-creates its camera on every entry).

## Findings (vanilla manual-camera pipeline)

- Components run in DESCENDING priority; ties keep insertion order and `SCR_ManualCamera`
  iterates the sorted array back to front.
- **Direction change stopped dead**: Acceleration and MovementInertia share priority 5 → inertia
  ran first, then Acceleration lerped the WHOLE frame delta (inertial carry included) by a ramp
  that resets on every no-input frame → A→D cut the glide to ~15 %. Fix: Acceleration priority 6.
- **Stop snap**: vanilla movement inertia ends the glide below a hard-coded per-frame 0.0002 m²
  (`INERTIA_THRESHOLD`, static const) ≈ 0.85 m/s at 60 fps, ≈ 2 m/s at 144 fps.
- **Infinite drift** (after lowering the cutoff): vanilla re-derives the glide from last frame's
  POSITION difference; float32 world positions (~0.24 mm steps at x 2–4 km) round the per-frame
  slowdown away once it is under half a step → speed freezes at ≈ step·τ·fps²/2 (≈ 0.35 m/s at
  60 fps, ≈ 2 m/s at 144 fps). Vanilla's snap sits just above it. Fix = `TS_GlideInertia…`: keeps
  its own velocity (m/s) + a constant brake (m/s²) → reaches exactly zero in finite time.
- **Right-button panning unsmoothed**: holding RMB rotates through the vanilla pipeline and
  freezes the cursor VRT reads. Vanilla rotation inertia is the same rate-EMA as VRT's but at
  0.03 s and its value is private + inverted at init → replaced by `TS_LookSmoothing…` (same
  algorithm, public time constant, default 0.83 s = VRT's alpha 1.2/s).
- **Stepped zoom** (Ctrl+wheel, ×0.9 FOV per notch): vanilla eases over 0.08 s; a longer ease
  alone LOSES notches because each target is taken from the current (still easing) FOV. Modded
  `SCR_ZoomManualCameraComponent` (the type must stay — the editor camera-info UI finds it by
  exact type), opt-in `m_bTS_AccumulateZoom`: wheel impulses compound on the target, continuous
  input (numpad +/-, gamepad) keeps the vanilla base and never pulls the target back. 0.4 s.
- Camera speed = vanilla RMB-held + wheel (`SCR_AdjustSpeed…`, ×0.1–16 readout, RMB click
  resets) — user-confirmed, unchanged.

## Armavision tab

Attributes dialog (toolbar) → "Smooth Camera": Movement glide (s), Movement brake (m/s²),
Look smoothing (s — drives BOTH `TS_LookSmoothing…` and VRT's alpha = 1/τ), Mouse-look
sensitivity (VRT yaw+pitch, deg/px), Zoom smoothing (s). Attributes are local (`m_bIsServer 0`),
read/write the camera components like vanilla `SCR_LensFlareEditorAttribute`; a slider whose
component is missing returns null and hides. Session-only persistence (statics).
`TS_VRTSmoothCamTuning.c` is a modded VRT class → a hard script dependency on VRT.

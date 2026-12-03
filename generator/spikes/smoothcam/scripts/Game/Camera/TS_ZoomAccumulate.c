//! TS: opt-in smooth wheel zoom (TS_WebSpikeSmoothCam).
//! Vanilla sets every new zoom target from the CURRENT field of view. With a longer ease
//! (m_fInertiaStrength) that loses wheel notches: the FOV hasn't caught up yet, so the next
//! notch restarts from it. m_bTS_AccumulateZoom compounds a fresh impulse (wheel notch) on
//! the target instead; continuous input (numpad +/-, gamepad) keeps the vanilla base so it
//! can't compound every frame, and never pulls the target back. Off = vanilla behaviour.
[BaseContainerProps(), SCR_BaseManualCameraComponentTitle()]
modded class SCR_ZoomManualCameraComponent
{
	[Attribute("0", desc: "TS: wheel notches compound on the zoom target while the zoom is still easing.")]
	protected bool m_bTS_AccumulateZoom;

	protected float m_fTS_PrevZoomInput;

	//------------------------------------------------------------------------------------------------
	//! Zoom ease time constant (s) — vanilla's m_fInertiaStrength is used as one directly
	float TS_GetZoomEase()
	{
		return m_fInertiaStrength;
	}

	//------------------------------------------------------------------------------------------------
	void TS_SetZoomEase(float ease)
	{
		m_fInertiaStrength = Math.Max(ease, 0.001);
	}

	//------------------------------------------------------------------------------------------------
	override void EOnCameraFrame(SCR_ManualCameraParam param)
	{
		if (!m_bTS_AccumulateZoom)
		{
			super.EOnCameraFrame(param);
			return;
		}

		if (!param.isManualInputEnabled)
			return;

		InputManager inputManager = GetInputManager();
		if (inputManager.GetActionValue("ManualCameraZoomReset"))
		{
			m_fTargetFOV = GetCameraEntity().GetDefaultFOV();
			m_bIsAnimating = true;
		}

		float input = 0;
		if (inputManager.IsUsingMouseAndKeyboard() || inputManager.GetActionValue("ManualCameraModifier"))
			input = inputManager.GetActionValue("ManualCameraZoom");

		if (input != 0)
		{
			float targetFOV;
			if (m_bIsAnimating && m_fTS_PrevZoomInput == 0)
			{
				//--- Fresh impulse (wheel notch): compound on the target that is still easing in
				targetFOV = m_fTargetFOV * (1 - input * m_fCoef);
			}
			else
			{
				//--- Continuous input: vanilla base, but never pull the target back
				targetFOV = param.fov * (1 - input * m_fCoef);
				if (m_bIsAnimating)
				{
					if (input > 0)
						targetFOV = Math.Min(targetFOV, m_fTargetFOV);
					else
						targetFOV = Math.Max(targetFOV, m_fTargetFOV);
				}
			}

			m_fTargetFOV = Math.Clamp(targetFOV, m_fMinFOV, m_fMaxFOV);
			m_bIsAnimating = true;
		}
		m_fTS_PrevZoomInput = input;

		if (m_bIsInstant)
		{
			m_bIsInstant = false;
			param.fov = m_fTargetFOV;
			param.isDirty = true;
			m_OnZoomChange.Invoke(param.fov);
		}
		else if (m_bIsAnimating)
		{
			param.fov = Math.Lerp(param.fov, m_fTargetFOV, Math.Min(param.timeSlice / m_fInertiaStrength, 1));
			param.isDirty = true;
			if (Math.AbsFloat(param.fov - m_fTargetFOV) < INERTIA_THRESHOLD)
				m_bIsAnimating = false;

			m_OnZoomChange.Invoke(param.fov);
		}
	}

	//------------------------------------------------------------------------------------------------
	override bool EOnCameraInit()
	{
		//--- Value tuned in the Armavision "Smooth Camera" tab this session (opted-in cameras only)
		if (m_bTS_AccumulateZoom && TS_SmoothCamSettings.s_fZoomEase > 0)
			m_fInertiaStrength = TS_SmoothCamSettings.s_fZoomEase;

		return super.EOnCameraInit();
	}
}

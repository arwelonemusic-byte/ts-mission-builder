//! TS: runtime tuning hooks for VRT Smooth Camera's mouse-look (TS_WebSpikeSmoothCam),
//! driven by the Armavision "Smooth Camera" tab. Needs the VRT Smooth Camera addon.
modded class VRT_SmoothRotManualCameraComponent
{
	//------------------------------------------------------------------------------------------------
	//! Smoothing as a time constant (s); VRT stores it as its inverse, alpha per second
	float TS_GetSmoothTime()
	{
		return 1 / Math.Max(m_AlphaPerSecond, 0.001);
	}

	//------------------------------------------------------------------------------------------------
	void TS_SetSmoothTime(float smoothTime)
	{
		m_AlphaPerSecond = 1 / Math.Max(smoothTime, 0.001);
	}

	//------------------------------------------------------------------------------------------------
	float TS_GetSensitivity()
	{
		return m_YawSensitivity;
	}

	//------------------------------------------------------------------------------------------------
	void TS_SetSensitivity(float sensitivity)
	{
		m_YawSensitivity = sensitivity;
		m_PitchSensitivity = sensitivity;
	}

	//------------------------------------------------------------------------------------------------
	//! Called by VRT whenever the camera activates — re-apply this session's tuning on top
	override protected void LoadSettingsFromConf()
	{
		super.LoadSettingsFromConf();

		if (TS_SmoothCamSettings.s_fLookSmoothing > 0)
			TS_SetSmoothTime(TS_SmoothCamSettings.s_fLookSmoothing);

		if (TS_SmoothCamSettings.s_fLookSensitivity > 0)
			TS_SetSensitivity(TS_SmoothCamSettings.s_fLookSensitivity);
	}
}

//! TS: rotation smoothing for the manual camera (TS_WebSpikeSmoothCam).
//! Same algorithm as vanilla SCR_RotationInertiaManualCameraComponent (the rotation rate eases
//! toward the input rate), but with a public time constant the Armavision "Smooth Camera" tab
//! can change at runtime — the vanilla value is private and inverted at init.
[BaseContainerProps(), SCR_BaseManualCameraComponentTitle()]
class TS_LookSmoothingManualCameraComponent : SCR_BaseManualCameraComponent
{
	protected static const float SETTLED_THRESHOLD = 0.0002; //--- Squared rotation rate, as vanilla

	[Attribute(defvalue: "0.83", desc: "Look smoothing time constant (s). Larger = smoother, laggier rotation.")]
	protected float m_fSmoothTime;

	protected vector m_vRotDelta;

	//------------------------------------------------------------------------------------------------
	float GetSmoothTime()
	{
		return m_fSmoothTime;
	}

	//------------------------------------------------------------------------------------------------
	void SetSmoothTime(float smoothTime)
	{
		m_fSmoothTime = Math.Max(smoothTime, 0.001);
	}

	//------------------------------------------------------------------------------------------------
	override void EOnCameraFrame(SCR_ManualCameraParam param)
	{
		//--- Settled: no input and no rotation left to ease out
		if (!param.isManualInput && m_vRotDelta.LengthSq() < SETTLED_THRESHOLD)
			return;

		m_vRotDelta = vector.Lerp(m_vRotDelta, param.rotDelta, Math.Min(param.timeSlice / m_fSmoothTime, 1));
		param.rotDelta = m_vRotDelta;
		param.isDirty = true;
	}

	//------------------------------------------------------------------------------------------------
	override bool EOnCameraInit()
	{
		//--- Value tuned in the Armavision "Smooth Camera" tab this session
		if (TS_SmoothCamSettings.s_fLookSmoothing > 0)
			m_fSmoothTime = TS_SmoothCamSettings.s_fLookSmoothing;

		m_fSmoothTime = Math.Max(m_fSmoothTime, 0.001);
		return true;
	}
}

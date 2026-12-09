//! TS: manual-camera movement inertia that glides and comes to a clean stop (TS_WebSpikeSmoothCam).
//! Replaces vanilla SCR_MovementInertiaManualCameraComponent, which (1) re-derives the glide
//! from last frame's position difference — float32 world positions round that to ~0.2 mm
//! steps, so a long glide stops decaying and drifts forever — and (2) hides it by snapping to
//! a halt below a fixed per-frame distance. Here the velocity is kept in this component (m/s)
//! and converges to the input-driven velocity by an exponential glide plus a constant brake,
//! so it reaches the target exactly, in finite time, with no snap.
[BaseContainerProps(), SCR_BaseManualCameraComponentTitle()]
class TS_GlideInertiaManualCameraComponent : SCR_BaseManualCameraComponent
{
	[Attribute(defvalue: "0.8", desc: "Glide time constant (s). Larger = longer glide.")]
	protected float m_fGlideTime;

	[Attribute(defvalue: "1", desc: "Constant braking (m/s^2) on top of the glide; ends the slow tail. 0 = pure exponential (never quite stops).")]
	protected float m_fBrake;

	protected vector m_vVelocity; //!< Glide velocity in m/s, camera-local space

	//------------------------------------------------------------------------------------------------
	float GetGlideTime()
	{
		return m_fGlideTime;
	}

	//------------------------------------------------------------------------------------------------
	void SetGlideTime(float glideTime)
	{
		m_fGlideTime = Math.Max(glideTime, 0.001);
	}

	//------------------------------------------------------------------------------------------------
	float GetBrake()
	{
		return m_fBrake;
	}

	//------------------------------------------------------------------------------------------------
	void SetBrake(float brake)
	{
		m_fBrake = Math.Max(brake, 0);
	}

	//------------------------------------------------------------------------------------------------
	override void EOnCameraFrame(SCR_ManualCameraParam param)
	{
		float timeSlice = param.timeSlice;
		if (timeSlice <= 0)
			return;

		//--- Velocity the input components asked for this frame (m/s)
		vector target = (param.transform[3] - param.transformOriginal[3]) * (1 / timeSlice);

		//--- Settled: nothing to glide, leave the transform to the other components
		if (!param.isManualInput && vector.DistanceSq(target, m_vVelocity) < 0.000001)
		{
			m_vVelocity = target;
			return;
		}

		//--- Exponential glide toward the target...
		float progress = Math.Min(timeSlice / m_fGlideTime, 1);
		m_vVelocity = vector.Lerp(m_vVelocity, target, progress);

		//--- ...plus a constant brake, so the last bit of the difference closes in finite time
		vector diff = m_vVelocity - target;
		float diffLength = diff.Length();
		float brakeStep = m_fBrake * timeSlice;
		if (diffLength <= brakeStep)
			m_vVelocity = target;
		else
			m_vVelocity = target + diff * ((diffLength - brakeStep) / diffLength);

		param.transform[3] = param.transformOriginal[3] + m_vVelocity * timeSlice;
		param.isDirty = true;
	}

	//------------------------------------------------------------------------------------------------
	override bool EOnCameraInit()
	{
		//--- Values tuned in the Armavision "Smooth Camera" tab this session
		if (TS_SmoothCamSettings.s_fGlideTime > 0)
			m_fGlideTime = TS_SmoothCamSettings.s_fGlideTime;

		if (TS_SmoothCamSettings.s_fBrake >= 0)
			m_fBrake = TS_SmoothCamSettings.s_fBrake;

		m_fGlideTime = Math.Max(m_fGlideTime, 0.001);
		return true;
	}
}

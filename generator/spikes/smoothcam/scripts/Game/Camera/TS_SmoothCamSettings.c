//! TS: Armavision "Smooth Camera" tab (TS_WebSpikeSmoothCam).
//! Sliders in the Photo-mode attributes dialog that tune the camera components live.

//------------------------------------------------------------------------------------------------
enum TS_ESmoothCamParam
{
	GLIDE_TIME,
	BRAKE,
	LOOK_SMOOTHING,
	LOOK_SENSITIVITY,
	ZOOM_EASE,
}

//------------------------------------------------------------------------------------------------
//! Values set from the tab. Photo mode re-creates its camera on every entry, so the components
//! re-apply these on init — tuning survives leaving and re-entering Armavision, and resets when
//! the game restarts. -1 = not tuned yet, keep the prefab value.
class TS_SmoothCamSettings
{
	static float s_fGlideTime = -1;
	static float s_fBrake = -1;
	static float s_fLookSmoothing = -1;
	static float s_fLookSensitivity = -1;
	static float s_fZoomEase = -1;
}

//------------------------------------------------------------------------------------------------
//! One slider of the tab; m_eTS_Param picks the camera setting it reads and writes.
[BaseContainerProps(), SCR_BaseEditorAttributeCustomTitle()]
class TS_SmoothCamEditorAttribute : SCR_BaseValueListEditorAttribute
{
	[Attribute("0", UIWidgets.ComboBox, enums: ParamEnumArray.FromEnum(TS_ESmoothCamParam))]
	protected TS_ESmoothCamParam m_eTS_Param;

	//------------------------------------------------------------------------------------------------
	protected SCR_ManualCamera GetCamera()
	{
		SCR_CameraEditorComponent cameraComponent = SCR_CameraEditorComponent.Cast(SCR_CameraEditorComponent.GetInstance(SCR_CameraEditorComponent));
		if (!cameraComponent)
			return null;

		return cameraComponent.GetCamera();
	}

	//------------------------------------------------------------------------------------------------
	override SCR_BaseEditorAttributeVar ReadVariable(Managed item, SCR_AttributesManagerEditorComponent manager)
	{
		SCR_ManualCamera camera = GetCamera();
		if (!camera)
			return null;

		TS_GlideInertiaManualCameraComponent glide = TS_GlideInertiaManualCameraComponent.Cast(camera.FindCameraComponent(TS_GlideInertiaManualCameraComponent));
		TS_LookSmoothingManualCameraComponent look = TS_LookSmoothingManualCameraComponent.Cast(camera.FindCameraComponent(TS_LookSmoothingManualCameraComponent));
		SCR_ZoomManualCameraComponent zoom = SCR_ZoomManualCameraComponent.Cast(camera.FindCameraComponent(SCR_ZoomManualCameraComponent));
		VRT_SmoothRotManualCameraComponent vrt = VRT_SmoothRotManualCameraComponent.Cast(camera.FindComponent(VRT_SmoothRotManualCameraComponent));

		//--- Returning null hides the slider (component missing on this camera)
		if (m_eTS_Param == TS_ESmoothCamParam.GLIDE_TIME && glide)
			return SCR_BaseEditorAttributeVar.CreateFloat(glide.GetGlideTime());

		if (m_eTS_Param == TS_ESmoothCamParam.BRAKE && glide)
			return SCR_BaseEditorAttributeVar.CreateFloat(glide.GetBrake());

		if (m_eTS_Param == TS_ESmoothCamParam.LOOK_SMOOTHING && look)
			return SCR_BaseEditorAttributeVar.CreateFloat(look.GetSmoothTime());

		if (m_eTS_Param == TS_ESmoothCamParam.LOOK_SENSITIVITY && vrt)
			return SCR_BaseEditorAttributeVar.CreateFloat(vrt.TS_GetSensitivity());

		if (m_eTS_Param == TS_ESmoothCamParam.ZOOM_EASE && zoom)
			return SCR_BaseEditorAttributeVar.CreateFloat(zoom.TS_GetZoomEase());

		return null;
	}

	//------------------------------------------------------------------------------------------------
	override void WriteVariable(Managed item, SCR_BaseEditorAttributeVar var, SCR_AttributesManagerEditorComponent manager, int playerID)
	{
		if (!var)
			return;

		SCR_ManualCamera camera = GetCamera();
		if (!camera)
			return;

		TS_GlideInertiaManualCameraComponent glide = TS_GlideInertiaManualCameraComponent.Cast(camera.FindCameraComponent(TS_GlideInertiaManualCameraComponent));
		TS_LookSmoothingManualCameraComponent look = TS_LookSmoothingManualCameraComponent.Cast(camera.FindCameraComponent(TS_LookSmoothingManualCameraComponent));
		SCR_ZoomManualCameraComponent zoom = SCR_ZoomManualCameraComponent.Cast(camera.FindCameraComponent(SCR_ZoomManualCameraComponent));
		VRT_SmoothRotManualCameraComponent vrt = VRT_SmoothRotManualCameraComponent.Cast(camera.FindComponent(VRT_SmoothRotManualCameraComponent));

		float value = var.GetFloat();

		if (m_eTS_Param == TS_ESmoothCamParam.GLIDE_TIME)
		{
			TS_SmoothCamSettings.s_fGlideTime = value;
			if (glide)
				glide.SetGlideTime(value);
		}
		else if (m_eTS_Param == TS_ESmoothCamParam.BRAKE)
		{
			TS_SmoothCamSettings.s_fBrake = value;
			if (glide)
				glide.SetBrake(value);
		}
		else if (m_eTS_Param == TS_ESmoothCamParam.LOOK_SMOOTHING)
		{
			//--- One feel for both rotation paths: right-button panning and VRT's smooth mouse-look
			TS_SmoothCamSettings.s_fLookSmoothing = value;
			if (look)
				look.SetSmoothTime(value);

			if (vrt)
				vrt.TS_SetSmoothTime(value);
		}
		else if (m_eTS_Param == TS_ESmoothCamParam.LOOK_SENSITIVITY)
		{
			TS_SmoothCamSettings.s_fLookSensitivity = value;
			if (vrt)
				vrt.TS_SetSensitivity(value);
		}
		else if (m_eTS_Param == TS_ESmoothCamParam.ZOOM_EASE)
		{
			TS_SmoothCamSettings.s_fZoomEase = value;
			if (zoom)
				zoom.TS_SetZoomEase(value);
		}
	}
}

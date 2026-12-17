// Loadout harvest runner (TS Mission Builder, generator/tools/loadout-harvest).
// NOT part of any mission or of the toolkit: harvest.mjs copies this file into a throwaway
// addon. In play mode it measures every listed item prefab, then spawns every listed
// character, and logs each storage, slot and stored item as the ENGINE reports them.
// Output = "TSLS|..." lines in console.log, parsed by harvest.mjs collect.
//   A|idx|<item info>                      one per measured item
//   C|idx|pass|prefab   ...   CE|idx|pass  one block per character
//   S|tag|path|class|k|slots|maxVolume|occupied|maxDims|maxLoad|purpose|priority
//   L|tag|path|k|slot index|slot name|<item info, empty for an empty slot>
//   item info = prefab|ownVolume|ownWeight|dims|totalVolume|totalWeight|commonType|rawName

[EntityEditorProps(category: "TS/Harvest", description: "Loadout harvest runner")]
class TS_LoadoutHarvestRunnerClass : GenericEntityClass
{
}

class TS_LoadoutHarvestRunner : GenericEntity
{
	[Attribute("", UIWidgets.ResourceNamePicker, "Characters to spawn and dump", "et")]
	protected ref array<ResourceName> m_aCharacters;

	[Attribute("", UIWidgets.ResourceNamePicker, "Items to measure", "et")]
	protected ref array<ResourceName> m_aItems;

	[Attribute("4")]
	protected int m_iBatch;

	[Attribute("20")]
	protected int m_iWaitFrames;

	[Attribute("0")]
	protected int m_iEarlyDumps;

	protected int m_iFrame;
	protected int m_iNextItem;
	protected int m_iNextChar;
	protected int m_iDumpAt;
	protected bool m_bStarted;
	protected bool m_bDone;
	protected ref array<IEntity> m_aLive;
	protected ref array<int> m_aLiveIdx;
	protected ref set<IEntity> m_Visited;

	//------------------------------------------------------------------------------------------------
	void TS_LoadoutHarvestRunner(IEntitySource src, IEntity parent)
	{
		SetEventMask(EntityEvent.INIT | EntityEvent.FRAME);
		SetFlags(EntityFlags.ACTIVE, true);
	}

	//------------------------------------------------------------------------------------------------
	override void EOnInit(IEntity owner)
	{
		if (!GetGame().InPlayMode())
			return;

		m_aLive = {};
		m_aLiveIdx = {};
		m_Visited = new set<IEntity>();
		m_bStarted = true;

		int chars = 0;
		if (m_aCharacters)
			chars = m_aCharacters.Count();

		int items = 0;
		if (m_aItems)
			items = m_aItems.Count();

		Print("TSLS|BEGIN|" + chars + "|" + items);
	}

	//------------------------------------------------------------------------------------------------
	override void EOnFrame(IEntity owner, float timeSlice)
	{
		if (!m_bStarted || m_bDone)
			return;

		m_iFrame++;
		if (m_iFrame < 90)
			return;

		// Phase 1: item measurements
		if (m_aItems && m_iNextItem < m_aItems.Count())
		{
			for (int n = 0; n < 20; n++)
			{
				if (m_iNextItem >= m_aItems.Count())
					break;

				MeasureItem(m_iNextItem);
				m_iNextItem++;
			}

			return;
		}

		// Phase 2: characters, a batch at a time
		if (!m_aLive.IsEmpty())
		{
			if (m_iFrame < m_iDumpAt)
				return;

			foreach (int i, IEntity ent : m_aLive)
			{
				if (!ent)
				{
					Print("TSLS|GONE|" + m_aLiveIdx[i]);
					continue;
				}

				DumpCharacter(m_aLiveIdx[i], 1, ent);
				SCR_EntityHelper.DeleteEntityAndChildren(ent);
			}

			m_aLive.Clear();
			m_aLiveIdx.Clear();
			return;
		}

		if (m_aCharacters && m_iNextChar < m_aCharacters.Count())
		{
			for (int b = 0; b < m_iBatch; b++)
			{
				if (m_iNextChar >= m_aCharacters.Count())
					break;

				int idx = m_iNextChar;
				m_iNextChar++;

				ResourceName prefab = m_aCharacters[idx];
				IEntity ent = SpawnAt(prefab, b + 1);
				if (!ent)
				{
					Print("TSLS|C|" + idx + "|-1|" + prefab + "|SPAWNFAIL");
					continue;
				}

				if (idx < m_iEarlyDumps)
					DumpCharacter(idx, 0, ent);

				m_aLive.Insert(ent);
				m_aLiveIdx.Insert(idx);
			}

			m_iDumpAt = m_iFrame + m_iWaitFrames;
			return;
		}

		m_bDone = true;
		Print("TSLS|END|" + m_iFrame);
	}

	//------------------------------------------------------------------------------------------------
	protected IEntity SpawnAt(ResourceName prefab, int column)
	{
		Resource res = Resource.Load(prefab);
		if (!res || !res.IsValid())
			return null;

		EntitySpawnParams params = new EntitySpawnParams();
		params.TransformMode = ETransformMode.WORLD;

		vector pos = GetOrigin();
		float offset = column * 3.0;
		pos[0] = pos[0] + offset;
		pos[1] = GetWorld().GetSurfaceY(pos[0], pos[2]);
		params.Transform[3] = pos;

		return GetGame().SpawnEntityPrefab(res, GetWorld(), params);
	}

	//------------------------------------------------------------------------------------------------
	protected void MeasureItem(int idx)
	{
		ResourceName prefab = m_aItems[idx];
		IEntity ent = SpawnAt(prefab, 0);
		if (!ent)
		{
			Print("TSLS|A|" + idx + "|" + prefab + "|SPAWNFAIL");
			return;
		}

		Print("TSLS|A|" + idx + "|" + ItemInfo(ent));

		m_Visited.Clear();
		DumpEntity("A" + idx, ent, "", 0);
		SCR_EntityHelper.DeleteEntityAndChildren(ent);
	}

	//------------------------------------------------------------------------------------------------
	protected void DumpCharacter(int idx, int pass, IEntity ent)
	{
		string prefab = "";
		EntityPrefabData prefabData = ent.GetPrefabData();
		if (prefabData)
			prefab = prefabData.GetPrefabName();

		Print("TSLS|C|" + idx + "|" + pass + "|" + prefab);

		m_Visited.Clear();
		DumpEntity("C" + idx + "." + pass, ent, "", 0);
		Print("TSLS|CE|" + idx + "|" + pass);
	}

	//------------------------------------------------------------------------------------------------
	//! One S line per storage component, one L line per slot (empty slots included)
	protected void DumpEntity(string tag, IEntity ent, string path, int depth)
	{
		if (!ent || depth > 8)
			return;

		if (m_Visited.Contains(ent))
			return;

		m_Visited.Insert(ent);

		array<Managed> comps = {};
		ent.FindComponents(BaseInventoryStorageComponent, comps);

		foreach (int k, Managed managed : comps)
		{
			BaseInventoryStorageComponent storage = BaseInventoryStorageComponent.Cast(managed);
			if (!storage)
				continue;

			float maxLoad = -1;
			SCR_UniversalInventoryStorageComponent universal = SCR_UniversalInventoryStorageComponent.Cast(storage);
			if (universal)
				maxLoad = universal.GetMaxLoad();

			int slots = storage.GetSlotsCount();
			int purpose = storage.GetPurpose();
			int priority = storage.GetPriority();
			float maxVolume = storage.GetMaxVolumeCapacity();
			float occupied = storage.GetOccupiedSpace();
			string maxDims = storage.GetMaxDimensionCapacity().ToString();

			Print("TSLS|S|" + tag + "|" + path + "|" + storage.Type().ToString() + "|" + k + "|" + slots + "|" + maxVolume + "|" + occupied + "|" + maxDims + "|" + maxLoad + "|" + purpose + "|" + priority);

			for (int i = 0; i < slots; i++)
			{
				InventoryStorageSlot slot = storage.GetSlot(i);
				if (!slot)
					continue;

				string slotName = slot.GetSourceName();
				IEntity item = slot.GetAttachedEntity();
				if (!item)
				{
					Print("TSLS|L|" + tag + "|" + path + "|" + k + "|" + i + "|" + slotName + "|");
					continue;
				}

				Print("TSLS|L|" + tag + "|" + path + "|" + k + "|" + i + "|" + slotName + "|" + ItemInfo(item));

				string file = "";
				EntityPrefabData itemData = item.GetPrefabData();
				if (itemData)
					file = FilePath.StripPath(itemData.GetPrefabName());

				string childPath = slotName + "/" + file;
				if (!path.IsEmpty())
					childPath = path + "/" + childPath;

				DumpEntity(tag, item, childPath, depth + 1);
			}
		}
	}

	//------------------------------------------------------------------------------------------------
	//! prefab|ownVolume|ownWeight|dims|totalVolume|totalWeight|commonType|rawName
	protected string ItemInfo(IEntity item)
	{
		string itemRef = "";
		EntityPrefabData prefabData = item.GetPrefabData();
		if (prefabData)
			itemRef = prefabData.GetPrefabName();

		float totalVolume = -1;
		float totalWeight = -1;
		float ownVolume = -1;
		float ownWeight = -1;
		string dims = "";
		string common = "";
		string rawName = "";

		InventoryItemComponent itemComponent = InventoryItemComponent.Cast(item.FindComponent(InventoryItemComponent));
		if (itemComponent)
		{
			totalVolume = itemComponent.GetTotalVolume();
			totalWeight = itemComponent.GetTotalWeight();

			UIInfo uiInfo = itemComponent.GetUIInfo();
			if (uiInfo)
				rawName = uiInfo.GetName();

			ItemAttributeCollection attributes = itemComponent.GetAttributes();
			if (attributes)
			{
				common = typename.EnumToString(ECommonItemType, attributes.GetCommonType());

				ItemPhysicalAttributes physical = ItemPhysicalAttributes.Cast(attributes.FindAttribute(ItemPhysicalAttributes));
				if (physical)
				{
					ownVolume = physical.GetVolume();
					ownWeight = physical.GetWeight();
					dims = physical.GetDimensions().ToString();
				}
			}
		}

		return itemRef + "|" + ownVolume + "|" + ownWeight + "|" + dims + "|" + totalVolume + "|" + totalWeight + "|" + common + "|" + rawName;
	}
}

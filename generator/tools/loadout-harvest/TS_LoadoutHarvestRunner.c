// Loadout harvest runner (TS Mission Builder, generator/tools/loadout-harvest).
// NOT part of any mission or of the toolkit: harvest.mjs copies this file into a throwaway
// addon. In play mode it measures every listed item prefab, then spawns every listed
// character, and logs each storage, slot and stored item as the ENGINE reports them.
// Output = "TSLS|..." lines in console.log, parsed by harvest.mjs collect.
//   A|idx|<item info>                      one per measured item, a few frames after it spawned
//   B|idx|<item info>                      the same item in its spawn frame, before it settled
//   PD|k|probe prefab|max item size|capacity   one per probe storage
//   P|idx|how many of the PREFAB the engine says fit the carrier's cargo|one 0/1 per probe: an empty
//         probe storage accepts the prefab (resource-level checks: what starting items go through)
//   C|idx|pass|prefab   ...   CE|idx|pass  one block per character
//   S|tag|path|class|k|slots|maxVolume|occupied|maxDims|maxLoad|purpose|priority
//   L|tag|path|k|slot index|slot name|<item info, empty for an empty slot>
//   F|tag|path|k|slot name|enabled|pre-fill prefab|allowed types|compatible types   (slot SOURCE data, right after its S line)
//   E|idx|entry GUID|TargetStorage|TargetPurpose|item count   +   EI|idx|entry GUID|prefab   (the prefab's effective InitialInventoryItems)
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

	[Attribute("", UIWidgets.ResourceNamePicker, "Gear with a cargo storage: one per distinct max item size, asked whether each item fits", "et")]
	protected ref array<ResourceName> m_aProbes;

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
	protected IEntity m_Carrier;
	protected InventoryStorageManagerComponent m_CarrierManager;
	protected BaseInventoryStorageComponent m_CarrierStorage;
	protected ref array<IEntity> m_aProbeEntities;
	protected ref array<BaseInventoryStorageComponent> m_aProbeStorages;
	protected ref array<float> m_aLiveItemVolume;
	protected ref array<string> m_aLiveItemFits;
	protected ref array<IEntity> m_aLiveItems;
	protected ref array<int> m_aLiveItemIdx;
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
		m_aLiveItems = {};
		m_aLiveItemIdx = {};
		m_aLiveItemVolume = {};
		m_aLiveItemFits = {};
		m_aProbeEntities = {};
		m_aProbeStorages = {};

		if (m_aProbes)
		{
			foreach (int probeIdx, ResourceName probePrefab : m_aProbes)
			{
				m_aProbeEntities.Insert(SpawnAt(probePrefab, -45 - probeIdx));
			}
		}
		m_Visited = new set<IEntity>();
		m_bStarted = true;

		// carrier for the item measurements: a transport truck (cargo bed 1 m3, items up to 2 m, 4.5 t)
		m_Carrier = SpawnAt("{F1FBD0972FA5FE09}Prefabs/Vehicles/Wheeled/M923A1/M923A1_transport.et", -40);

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

		// Phase 1: item measurements, a batch at a time.
		// The engine places a character's starting items in the very frame they are created, and
		// in that frame an item whose size comes from its mesh or its dimensions has not settled
		// yet (an armour plate books 204 or 0 cm3 instead of the 100 it reports later, and fails
		// size checks it would pass a few frames on). So the engine's verdicts are taken HERE,
		// in the spawn frame: which probe storages accept the item's size, and how much cargo
		// space the carrier books for it. The A line (settled attributes) follows a few frames later.
		if (!m_aLiveItems.IsEmpty())
		{
			if (m_iFrame < m_iDumpAt)
				return;

			foreach (int i, IEntity item : m_aLiveItems)
			{
				if (!item)
					continue;

				Print("TSLS|P|" + m_aLiveItemIdx[i] + "|" + m_aLiveItemVolume[i] + "|" + m_aLiveItemFits[i]);
				MeasureItem(m_aLiveItemIdx[i], item);
			}

			m_aLiveItems.Clear();
			m_aLiveItemIdx.Clear();
			return;
		}

		if (m_aItems && m_iNextItem < m_aItems.Count())
		{
			ResolveCarrier();
			m_aLiveItemVolume.Clear();
			m_aLiveItemFits.Clear();

			for (int n = 0; n < 20; n++)
			{
				if (m_iNextItem >= m_aItems.Count())
					break;

				int itemIdx = m_iNextItem;
				m_iNextItem++;

				IEntity item = SpawnAt(m_aItems[itemIdx], -1 - n);
				if (!item)
				{
					Print("TSLS|A|" + itemIdx + "|" + m_aItems[itemIdx] + "|SPAWNFAIL");
					continue;
				}

				// B = the item as it is in its spawn frame
				Print("TSLS|B|" + itemIdx + "|" + ItemInfo(item));

				// The engine validates a character's starting items from the PREFAB, before anything
				// is spawned (the resource variants of the checks) — and for an item whose size comes
				// from its mesh that answer differs from what a spawned instance reports. So these
				// are the verdicts to harvest: does an EMPTY probe storage accept the prefab (volume
				// and item size together), and how many of it fit the carrier's 1 m3 (= its volume).
				ResourceName itemPrefab = m_aItems[itemIdx];
				string fits = "";
				foreach (BaseInventoryStorageComponent probe : m_aProbeStorages)
				{
					if (probe && probe.PerformVolumeValidationForResource(itemPrefab, true))
						fits += "1";
					else
						fits += "0";
				}

				float taken = -1;
				if (m_CarrierManager && m_CarrierStorage)
				{
					taken = m_CarrierStorage.GetEstimatedCountFitForResource(itemPrefab); // the carrier stays empty
				}

				m_aLiveItems.Insert(item);
				m_aLiveItemIdx.Insert(itemIdx);
				m_aLiveItemVolume.Insert(taken);
				m_aLiveItemFits.Insert(fits);
			}

			m_iDumpAt = m_iFrame + 4;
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
	//! Z|idx|strategy|volume|dimensions - the size the prefab DECLARES (defaults included). An item sized
	//! by its dimensions reports either this volume or the product of its dimensions, depending on the moment.
	protected void DeclaredSize(int idx, IEntity ent)
	{
		InventoryItemComponent itemComponent = InventoryItemComponent.Cast(ent.FindComponent(InventoryItemComponent));
		if (!itemComponent)
			return;

		BaseContainer source = itemComponent.GetComponentSource(ent);
		if (!source)
			return;

		BaseContainer attributes = source.GetObject("Attributes");
		if (!attributes)
			return;

		BaseContainer physical = attributes.GetObject("ItemPhysAttributes");
		if (!physical)
			return;

		int strategy = -1;
		float volume = -1;
		vector dims = vector.Zero;
		physical.Get("SizeSetupStrategy", strategy);
		physical.Get("ItemVolume", volume);
		physical.Get("ItemDimensions", dims);
		Print("TSLS|Z|" + idx + "|" + strategy + "|" + volume + "|" + dims.ToString());
	}

	//------------------------------------------------------------------------------------------------
	protected void MeasureItem(int idx, IEntity ent)
	{
		Print("TSLS|A|" + idx + "|" + ItemInfo(ent));
		DeclaredSize(idx, ent);

		m_Visited.Clear();
		DumpEntity("A" + idx, ent, "", 0);
		SCR_EntityHelper.DeleteEntityAndChildren(ent);
	}

	//------------------------------------------------------------------------------------------------
	//! The carrier's biggest cargo storage (a truck bed: 1 m3, items up to 2 m)
	protected void ResolveCarrier()
	{
		if (m_CarrierStorage || !m_Carrier)
			return;

		m_CarrierManager = InventoryStorageManagerComponent.Cast(m_Carrier.FindComponent(InventoryStorageManagerComponent));
		if (!m_CarrierManager)
			return;

		array<BaseInventoryStorageComponent> storages = {};
		m_CarrierManager.GetStorages(storages);

		float best = 0;
		foreach (BaseInventoryStorageComponent storage : storages)
		{
			float capacity = storage.GetMaxVolumeCapacity();
			if (capacity > best)
			{
				best = capacity;
				m_CarrierStorage = storage;
			}
		}

		Print("TSLS|CARRIER|" + storages.Count() + "|" + best);

		// probes: the first real cargo storage of each probe entity
		foreach (int probeIdx, IEntity probeEntity : m_aProbeEntities)
		{
			BaseInventoryStorageComponent found;
			if (probeEntity)
			{
				array<Managed> comps = {};
				probeEntity.FindComponents(SCR_UniversalInventoryStorageComponent, comps);
				foreach (Managed managed : comps)
				{
					BaseInventoryStorageComponent candidate = BaseInventoryStorageComponent.Cast(managed);
					if (candidate && candidate.GetMaxVolumeCapacity() > 1)
					{
						found = candidate;
						break;
					}
				}
			}

			m_aProbeStorages.Insert(found);

			string dims = "";
			float volume = -1;
			if (found)
			{
				dims = found.GetMaxDimensionCapacity().ToString();
				volume = found.GetMaxVolumeCapacity();
			}

			Print("TSLS|PD|" + probeIdx + "|" + m_aProbes[probeIdx] + "|" + dims + "|" + volume);
		}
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
		DumpEntries(idx, ent);
		Print("TSLS|CE|" + idx + "|" + pass);
	}

	//------------------------------------------------------------------------------------------------
	//! The prefab's effective InitialInventoryItems (inherited members included): the edited-kit
	//! emission has to blank every one of them by GUID before appending its own.
	protected void DumpEntries(int idx, IEntity ent)
	{
		SCR_InventoryStorageManagerComponent manager = SCR_InventoryStorageManagerComponent.Cast(ent.FindComponent(SCR_InventoryStorageManagerComponent));
		if (!manager)
			return;

		BaseContainer source = manager.GetComponentSource(ent);
		if (!source)
			return;

		BaseContainerList entries = source.GetObjectArray("InitialInventoryItems");
		if (!entries)
			return;

		for (int i = 0; i < entries.Count(); i++)
		{
			BaseContainer entry = entries.Get(i);
			if (!entry)
				continue;

			string target;
			entry.Get("TargetStorage", target);

			int purpose;
			entry.Get("TargetPurpose", purpose);

			array<ResourceName> prefabs = {};
			entry.Get("PrefabsToSpawn", prefabs);

			string guid = entry.GetName();
			Print("TSLS|E|" + idx + "|" + guid + "|" + target + "|" + purpose + "|" + prefabs.Count());
			foreach (ResourceName prefab : prefabs)
			{
				Print("TSLS|EI|" + idx + "|" + guid + "|" + prefab);
			}
		}
	}

	//------------------------------------------------------------------------------------------------
	//! Slot definitions as authored (type filters, pre-fill prefab, enabled flag) — not readable
	//! from the slot instances.
	protected void DumpSlotSources(string tag, string path, int k, IEntity ent, BaseInventoryStorageComponent storage)
	{
		BaseContainer source = storage.GetComponentSource(ent);
		if (!source)
			return;

		// MultiSlots (a SlotTemplate repeated NumSlots times) pre-fill a storage the same way, under the
		// template's name: the Koket camera bag fills its cargo this way. Logged like an initial slot.
		BaseContainerList multi = source.GetObjectArray("MultiSlots");
		if (multi)
		{
			for (int m = 0; m < multi.Count(); m++)
			{
				BaseContainer config = multi.Get(m);
				if (!config)
					continue;

				BaseContainer template = config.GetObject("SlotTemplate");
				if (!template)
					continue;

				ResourceName templatePrefill;
				template.Get("Prefab", templatePrefill);

				Print("TSLS|F|" + tag + "|" + path + "|" + k + "|" + template.GetName() + "|1|" + templatePrefill + "|" + JoinTypes(template, "AllowedItemTypes") + "|" + JoinTypes(template, "m_aCompatibleItemTypes"));
			}
		}

		BaseContainerList slots = source.GetObjectArray("InitialStorageSlots");
		if (!slots)
			return;

		for (int i = 0; i < slots.Count(); i++)
		{
			BaseContainer slot = slots.Get(i);
			if (!slot)
				continue;

			bool enabled = true;
			slot.Get("Enabled", enabled);

			ResourceName prefill;
			slot.Get("Prefab", prefill);

			string allowed = JoinTypes(slot, "AllowedItemTypes");
			string compatible = JoinTypes(slot, "m_aCompatibleItemTypes");

			Print("TSLS|F|" + tag + "|" + path + "|" + k + "|" + slot.GetName() + "|" + enabled + "|" + prefill + "|" + allowed + "|" + compatible);
		}
	}

	//------------------------------------------------------------------------------------------------
	//! Item-type list of a slot as comma-separated ECommonItemType names; "?" when unreadable
	protected string JoinTypes(BaseContainer slot, string varName)
	{
		string result = "";

		array<string> names = {};
		if (slot.Get(varName, names))
		{
			foreach (string name : names)
			{
				if (!result.IsEmpty())
					result += ",";

				result += name;
			}

			return result;
		}

		array<int> values = {};
		if (slot.Get(varName, values))
		{
			foreach (int value : values)
			{
				if (!result.IsEmpty())
					result += ",";

				result += typename.EnumToString(ECommonItemType, value);
			}

			return result;
		}

		return "?";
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
			DumpSlotSources(tag, path, k, ent, storage);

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

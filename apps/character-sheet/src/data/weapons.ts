import type { Weapon } from '../types'

export const WEAPONS: Weapon[] = [
  {
    id: 'weapon.greatsword', name: 'Greatsword', baseDie: 'd6',
    damageType: 'slashing', notes: 'Two-handed heavy blade.', tags: ['two-handed','heavy'], weightKg: 3.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.longsword', name: 'Longsword', baseDie: 'd6',
    damageType: 'slashing', notes: 'Versatile staple.', tags: ['versatile'], weightKg: 1.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.dagger', name: 'Dagger', baseDie: 'd4',
    damageType: 'piercing', notes: 'Light and concealable.', tags: ['light','finesse'], weightKg: 0.5,
    weaponType: 'thrown', rangeFt: 20
  },
  {
    id: 'weapon.flame-blade', name: 'Flame Blade', baseDie: 'd6',
    damageType: 'slashing', isMagical: true, element: 'fire',
    notes: 'Wreathed in flame. ARC adds fire bonus.', tags: ['magical','two-handed'], weightKg: 2.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.frost-brand', name: 'Frost Brand', baseDie: 'd6',
    damageType: 'slashing', isMagical: true, element: 'cold',
    notes: 'Chilling edge. ARC adds cold bonus.', tags: ['magical','versatile'], weightKg: 1.8,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.storm-pike', name: 'Storm Pike', baseDie: 'd8',
    damageType: 'piercing', isMagical: true, element: 'lightning',
    notes: 'Crackling spear. ARC adds lightning bonus.', tags: ['magical','reach'], weightKg: 3,
    weaponType: 'melee', rangeFt: 10
  },
  // --- Mundane / Simple Melee ---
  {
    id: 'weapon.club', name: 'Club', baseDie: 'd4',
    damageType: 'bludgeoning', notes: 'Sturdy wooden club.', tags: ['simple','light'], weightKg: 1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.quarterstaff', name: 'Quarterstaff', baseDie: 'd6',
    damageType: 'bludgeoning', notes: 'Balanced staff; two-handed for extra control.', tags: ['simple','versatile'], weightKg: 1.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.mace', name: 'Mace', baseDie: 'd6',
    damageType: 'bludgeoning', notes: 'Metal head, crushes armor.', tags: ['simple'], weightKg: 1.1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.sickle', name: 'Sickle', baseDie: 'd4',
    damageType: 'slashing', notes: 'Curved cutting blade.', tags: ['simple','light'], weightKg: 0.8,
    weaponType: 'melee', rangeFt: 5
  },

  // --- Martial / Finesse ---
  {
    id: 'weapon.shortsword', name: 'Shortsword', baseDie: 'd6',
    damageType: 'piercing', notes: 'Compact and agile.', tags: ['finesse','light'], weightKg: 1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.rapier', name: 'Rapier', baseDie: 'd8',
    damageType: 'piercing', notes: 'Elegant thrusting blade.', tags: ['finesse'], weightKg: 1.1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.scimitar', name: 'Scimitar', baseDie: 'd6',
    damageType: 'slashing', notes: 'Curved slicing sword.', tags: ['finesse','light'], weightKg: 1.2,
    weaponType: 'melee', rangeFt: 5
  },

  // --- Axes & Hammers ---
  {
    id: 'weapon.handaxe', name: 'Handaxe', baseDie: 'd6',
    damageType: 'slashing', notes: 'One-handed, also throwable.', tags: ['light'], weightKg: 0.9,
    weaponType: 'thrown', rangeFt: 20
  },
  {
    id: 'weapon.battleaxe', name: 'Battleaxe', baseDie: 'd8',
    damageType: 'slashing', notes: 'Hefty one-handed axe.', tags: ['versatile'], weightKg: 1.6,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.greataxe', name: 'Greataxe', baseDie: 'd12',
    damageType: 'slashing', notes: 'Two-handed brutal cleaver.', tags: ['two-handed','heavy'], weightKg: 3.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.warhammer', name: 'Warhammer', baseDie: 'd8',
    damageType: 'bludgeoning', notes: 'Armored foes beware.', tags: ['versatile'], weightKg: 2.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.maul', name: 'Maul', baseDie: 'd12',
    damageType: 'bludgeoning', notes: 'Massive two-handed hammer.', tags: ['two-handed','heavy'], weightKg: 5,
    weaponType: 'melee', rangeFt: 5
  },

  // --- Polearms & Reach ---
  {
    id: 'weapon.spear', name: 'Spear', baseDie: 'd6',
    damageType: 'piercing', notes: 'Thrust or throw.', tags: ['versatile'], weightKg: 1.2,
    weaponType: 'thrown', rangeFt: 20
  },
  {
    id: 'weapon.halberd', name: 'Halberd', baseDie: 'd10',
    damageType: 'slashing', notes: 'Axe blade with hook and spike.', tags: ['two-handed','reach','heavy'], weightKg: 3,
    weaponType: 'melee', rangeFt: 10
  },
  {
    id: 'weapon.glaive', name: 'Glaive', baseDie: 'd10',
    damageType: 'slashing', notes: 'Long blade on a pole.', tags: ['two-handed','reach','heavy'], weightKg: 3,
    weaponType: 'melee', rangeFt: 10
  },
  {
    id: 'weapon.trident', name: 'Trident', baseDie: 'd6',
    damageType: 'piercing', notes: 'Three-pronged spear.', tags: ['versatile'], weightKg: 2.5,
    weaponType: 'thrown', rangeFt: 20
  },
  {
    id: 'weapon.scythe', name: 'Scythe', baseDie: 'd10',
    damageType: 'slashing', notes: 'Sweeping crescent blade.', tags: ['two-handed','heavy'], weightKg: 3.2,
    weaponType: 'melee', rangeFt: 5
  },

  // --- Flails & Exotics ---
  {
    id: 'weapon.flail', name: 'Flail', baseDie: 'd8',
    damageType: 'bludgeoning', notes: 'Spiked head on a chain.', tags: ['martial'], weightKg: 1.8,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.morningstar', name: 'Morningstar', baseDie: 'd8',
    damageType: 'piercing', notes: 'Spiked mace head.', tags: ['martial'], weightKg: 1.6,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.whip', name: 'Whip', baseDie: 'd4',
    damageType: 'slashing', notes: 'Long lash; control and reach.', tags: ['finesse','reach','light'], weightKg: 1,
    weaponType: 'melee', rangeFt: 10
  },

  // --- Ranged ---
  {
    id: 'weapon.sling', name: 'Sling', baseDie: 'd4',
    damageType: 'bludgeoning', notes: 'Simple leather sling.', tags: ['ranged','simple'], weightKg: 0.2,
    weaponType: 'ranged', rangeFt: 30
  },
  {
    id: 'weapon.shortbow', name: 'Shortbow', baseDie: 'd6',
    damageType: 'piercing', notes: 'Compact bow for skirmishers.', tags: ['ranged','two-handed'], weightKg: 1,
    weaponType: 'ranged', rangeFt: 80
  },
  {
    id: 'weapon.longbow', name: 'Longbow', baseDie: 'd8',
    damageType: 'piercing', notes: 'Tall bow with great power.', tags: ['ranged','two-handed','heavy'], weightKg: 1.3,
    weaponType: 'ranged', rangeFt: 150
  },
  {
    id: 'weapon.light-crossbow', name: 'Light Crossbow', baseDie: 'd8',
    damageType: 'piercing', notes: 'Crank and load.', tags: ['ranged','loading'], weightKg: 2.5,
    weaponType: 'ranged', rangeFt: 80
  },
  {
    id: 'weapon.heavy-crossbow', name: 'Heavy Crossbow', baseDie: 'd10',
    damageType: 'piercing', notes: 'Slow but devastating.', tags: ['ranged','loading','heavy'], weightKg: 6.8,
    weaponType: 'ranged', rangeFt: 100
  },

  // --- Magical Weapons (Rare) ---
  {
    id: 'weapon.blazebrand', name: 'Blazebrand', baseDie: 'd8',
    damageType: 'slashing', isMagical: true, element: 'fire',
    notes: 'Searing arc; ARC adds fire bonus. Ignites oil.', tags: ['magical','versatile'], weightKg: 1.6,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.glacier-fang', name: 'Glacier Fang', baseDie: 'd8',
    damageType: 'piercing', isMagical: true, element: 'cold',
    notes: 'Freezing thrust; ARC adds cold bonus. Slows on crit.', tags: ['magical','finesse'], weightKg: 1.1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.thundermaw', name: 'Thundermaw', baseDie: 'd10',
    damageType: 'bludgeoning', isMagical: true, element: 'lightning',
    notes: 'Crackling impact; ARC adds lightning bonus. Knocks back.', tags: ['magical','two-handed','heavy'], weightKg: 4.5,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.vinewhisper', name: 'Vinewhisper', baseDie: 'd6',
    damageType: 'slashing', isMagical: true, element: 'acid',
    notes: 'Living blade; ARC adds nature bonus. Grabs on max die.', tags: ['magical','finesse'], weightKg: 1.2,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.moonsong-bow', name: 'Moonsong Bow', baseDie: 'd8',
    damageType: 'piercing', isMagical: true, element: 'radiant',
    notes: 'Lunar arrows; ARC adds radiant bonus. Glows in darkness.', tags: ['magical','ranged','two-handed'], weightKg: 1.2,
    weaponType: 'ranged', rangeFt: 120
  },
  {
    id: 'weapon.gloomreaper', name: 'Gloomreaper', baseDie: 'd10',
    damageType: 'necrotic', isMagical: true, element: 'necrotic',
    notes: 'Shadow-scythe; ARC adds necrotic bonus. Heals on slay.', tags: ['magical','two-handed','heavy'], weightKg: 3.3,
    weaponType: 'melee', rangeFt: 10
  },

  // --- Legendary Weapons (Very Rare+) ---
  {
    id: 'weapon.sunforged', name: 'Sunforged', baseDie: 'd10',
    damageType: 'radiant', isMagical: true, element: 'radiant',
    notes: 'Blade of dawn; ARC adds radiant. Advantage vs undead.', tags: ['legendary','versatile'], weightKg: 1.7,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.worldbreaker', name: 'Worldbreaker', baseDie: 'd12',
    damageType: 'bludgeoning', isMagical: true, element: 'thunder',
    notes: 'Titan maul; ARC adds thunder. Shockwaves on crit.', tags: ['legendary','two-handed','heavy'], weightKg: 6,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.heartseeker', name: 'Heartseeker', baseDie: 'd8',
    damageType: 'piercing', isMagical: true, element: 'psychic',
    notes: 'Whispers to its wielder; ARC adds psychic. Ignores cover on nat 20.', tags: ['legendary','finesse'], weightKg: 1,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.dragonfang-spear', name: 'Dragonfang Spear', baseDie: 'd10',
    damageType: 'piercing', isMagical: true, element: 'fire',
    notes: 'Forged from ancient wyrm; ARC adds fire. Reach + bleed.', tags: ['legendary','reach','two-handed'], weightKg: 2.8,
    weaponType: 'melee', rangeFt: 10
  },
  {
    id: 'weapon.nightbringer', name: 'Nightbringer', baseDie: 'd6',
    damageType: 'necrotic', isMagical: true, element: 'necrotic',
    notes: 'Dagger that drinks light; ARC adds necrotic. Vanish on max die.', tags: ['legendary','finesse','light'], weightKg: 0.6,
    weaponType: 'melee', rangeFt: 5
  },
  {
    id: 'weapon.tempest-call', name: 'Tempest Call', baseDie: 'd8',
    damageType: 'slashing', isMagical: true, element: 'lightning',
    notes: 'Twin scimitars crackle; ARC adds lightning. Extra attack on crit.', tags: ['legendary','finesse'], weightKg: 2.4,
    weaponType: 'melee', rangeFt: 5
  }
]
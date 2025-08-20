import type { Item } from '../types'

export const ITEMS: Item[] = [
  // Consumables
  { id: 'item.health-tonic', name: 'Health Tonic', description: 'Restore 20% of max HP.', tags: ['consumable'], weightKg: 0.5 },
  { id: 'item.smoke-bomb', name: 'Smoke Bomb', description: 'Brief vision block; advantage on Stealth.', tags: ['consumable'], weightKg: 0.2 },

  // Talismans (equipped in item slots)
  { id: 'item.power-talisman', name: 'Power Talisman', description: '+5 STR and +5 END while equipped (caps still apply).', tags: ['talisman'], bonusStats: { STR: 5, END: 5 }, weightKg: 0.1 },
  { id: 'item.moon-stone', name: 'Moon Stone', description: '+1 Spell Slot while equipped.', tags: ['talisman'], bonusSpellSlots: 1, weightKg: 0.2 },

  // Armor (equipped in item slots) — simple flat DR add for now
  { id: 'armor.leather', name: 'Leather Armor', description: '+5% Damage Negation while equipped.', tags: ['armor','armor:leather'], bonusDamageNegationPct: 5, bonusArmorClass: 2, weightKg: 10 },
  { id: 'armor.chain', name: 'Chain Armor', description: '+10% Damage Negation while equipped.', tags: ['armor','armor:chain'], bonusDamageNegationPct: 10, bonusArmorClass: 3, weightKg: 20 },
  { id: 'armor.metal', name: 'Metal Armor', description: '+15% Damage Negation while equipped.', tags: ['armor','armor:metal'], bonusDamageNegationPct: 15, bonusArmorClass: 5, weightKg: 30 },
  { id: 'armor.gold', name: 'Golden Armor', description: '+20% Damage Negation while equipped.', tags: ['armor','armor:gold'], bonusDamageNegationPct: 20, bonusArmorClass: 6, weightKg: 40 },

  // Utility example
  { id: 'item.traveler-pack', name: 'Traveler’s Pack', description: '+5 kg carry capacity while equipped.', tags: ['gear'], weightKg: 10 },

  // New Consumables
  { id: 'item.antidote', name: 'Antidote', description: 'Cures poison status.', tags: ['consumable'], weightKg: 0.1 },
  { id: 'item.firebomb', name: 'Firebomb', description: 'Deals fire damage to enemies in an area.', tags: ['consumable', 'offensive'], weightKg: 1 },

  // New Talismans
  { id: 'item.shadow-talisman', name: 'Shadow Talisman', description: '+10 Dexterity while equipped.', tags: ['talisman'], bonusStats: { DEX: 10 }, weightKg: 0.1 },
  { id: 'item.arcane-talisman', name: 'Arcane Talisman', description: '+2 Spell Slots while equipped.', tags: ['talisman'], bonusSpellSlots: 2, weightKg: 0.1 },
  { id: 'item.vitality-talisman', name: 'Vitality Talisman', description: '+10 Endurance and +10 HP while equipped.', tags: ['talisman'], bonusStats: { END: 10, VIG: 10 }, weightKg: 0.15 },
  { id: 'item.legendary-talisman', name: 'Legendary Talisman', description: '+5 to all stats and +3 Spell Slots while equipped.', tags: ['talisman'], bonusStats: { STR: 5, DEX: 5, END: 5, INT: 5, FTH: 5 }, bonusSpellSlots: 3, weightKg: 0.2 },

  // New Armor
  { id: 'armor.studded-leather', name: 'Studded Leather Armor', description: '+8% Damage Negation while equipped.', tags: ['armor','armor:leather'], bonusDamageNegationPct: 8, bonusArmorClass: 3, weightKg: 10 },
  { id: 'armor.scale-mail', name: 'Scale Mail Armor', description: '+12% Damage Negation while equipped.', tags: ['armor','armor:scale'], bonusDamageNegationPct: 12, bonusArmorClass: 4, weightKg: 22 },
  { id: 'armor.dragonscale', name: 'Dragonscale Armor', description: '+25% Damage Negation and +10 Armor Class while equipped.', tags: ['armor','armor:dragon'], bonusDamageNegationPct: 25, bonusArmorClass: 10, weightKg: 25 },
  { id: 'armor.mystic-robe', name: 'Mystic Robe', description: '+15% Damage Negation and +2 Spell Slots while equipped.', tags: ['armor','armor:robe'], bonusDamageNegationPct: 15, bonusArmorClass: 1, bonusSpellSlots: 2, weightKg: 3 },

  // Utility and Magic Gear
  { id: 'item.carrying-belt', name: 'Carrying Belt', description: '+10 kg carry capacity while equipped.', tags: ['gear'], weightKg: 1 },
  { id: 'item.magic-ring', name: 'Magic Ring', description: '+3 Spell Slots while equipped.', tags: ['gear', 'magic'], bonusSpellSlots: 3, weightKg: 0.1 },
  { id: 'item.boots-of-speed', name: 'Boots of Speed', description: '+15% movement speed while equipped.', tags: ['gear'], weightKg: 1.5 },
  { id: 'item.amulet-of-protection', name: 'Amulet of Protection', description: '+10% Damage Negation while equipped.', tags: ['gear'], bonusDamageNegationPct: 10, weightKg: 0.2 },
  { id: 'item.staff-of-power', name: 'Staff of Power', description: '+5 INT and +3 Spell Slots while equipped.', tags: ['gear', 'magic'], bonusStats: { INT: 5 }, bonusSpellSlots: 3, weightKg: 5 },
  { id: 'item.cloak-of-invisibility', name: 'Cloak of Invisibility', description: 'Grants invisibility for 10 seconds once per day.', tags: ['gear', 'magic', 'utility'], weightKg: 2 },
]
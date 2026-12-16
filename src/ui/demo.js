// Demo state based on the fixture screenshots (contest display horse + stable horse "1___").
import { BODY_PARTS, SCHEMA_VERSION, newHorse, newTarget } from "../core/schema.js";

const C = (...names) => Object.fromEntries(BODY_PARTS.map((p, i) => [p, names[i] || ""]));
// BODY_PARTS order: Coat Top, Coat Bottom, Hair, Hoof, Nose, Sock, Keratin, Paint, Pattern

export function buildDemo() {
  const now = Date.now();
  const target = newTarget({
    name: "Cosmetic Contest",
    colors: C("Zest", "Strawberry", "Tide", "Mist", "Rhubarb", "Forest", "Rosa", "GreenTea", "Cacao"),
    traits: ["Zig Zag Stripe Mask", "Back Patch", "Belly Dapple", "Head Diamond", "Broken Stripe Paint", "Front Body Paint", "Layered Hoof Fur", "Short Ankle Fur", "Ankle Fur", "Short Beard", "Short Chop Tail", "Shaggy Mane", "Dark Green"],
    endsAt: now + ((2 * 24 + 16) * 60 + 45) * 60000,
  });
  const H = (name, gender, colors, traits, ago = 0) => newHorse({ name, gender, colors, traits, createdAt: now - ago * 3600000 });
  const horses = [
    H("1___", "Mare", C("Biscuit", "Moose", "Toffee", "Wood", "Caribbean", "Ash", "Femur", "Parchment", "Copper"), ["Zig Zag Stripe Mask", "Peacock Appaloosa", "Striped Ankles", "Heart", "Neck Fur", "Eyelashes", "Heavy Hoof Fur", "Sleek Straight Tail", "Basic Mane", "Vibrant Dark Brown"], 1),
    H("Belle", "Mare", C("Glowvine", "Nectarine", "Sea", "Tuft", "Dragonfire", "Fern", "Witch", "Basil", "Onyx"), ["Back Patch", "Short Beard", "Dark Green", "Shaggy Mane"], 30),
    H("Blossom", "Mare", C("Zest", "Punch", "Lagoon", "Cloud", "Cherry", "Spruce", "Rouge", "Cypress", "Umber"), ["Belly Dapple", "Ankle Fur", "Short Chop Tail", "Dark Blue"], 28),
    H("Misty", "Mare", C("Sun", "Strawberry", "Raspberry", "Cloud", "Burn", "Forest", "Mulberry", "GreenTea", "Coal"), ["Layered Hoof Fur", "Tan Brown"], 20),
    H("Zinnia", "Mare", C("Corn", "Fuschia", "Tide", "Pastel", "Tomato", "Phthalo", "Schist", "Gobi", "Umber"), ["Front Body Paint", "Short Ankle Fur"], 12),
    H("Ripple", "Stallion", C("Zest", "Pepper", "Sprout", "Eclipse", "Dragonfire", "Haunt", "Rosa", "Breccia", "Obsidian"), ["Zig Zag Stripe Mask", "Broken Stripe Paint", "Shaggy Mane", "Dark Green"], 26),
    H("Kiwi", "Stallion", C("GreenApple", "Strawberry", "Sea", "Tuft", "Scarlet", "Fernshade", "Rustic", "Field", "Velvet"), ["Back Patch", "Short Beard", "Short Chop Tail"], 18),
    H("Layla", "Stallion", C("Sunglow", "Mango", "Tide", "Coquina", "Cherry", "Forest", "Witch", "Basil", "Onyx"), ["Belly Dapple", "Ankle Fur", "Olive Green"], 8),
    H("Juniper", "Stallion", C("Biscuit", "Moose", "Toffee", "Wood", "Caribbean", "Ash", "Femur", "Parchment", "Copper"), ["Basic Mane", "Neck Fur"], 4),
  ];
  return {
    version: SCHEMA_VERSION,
    horses,
    targets: [target],
    activeTargetId: target.id,
    observations: [],
    foals: [],
    breedingNow: null,
    settings: {},
  };
}

// Everything the Scrap currency can buy. Strictly cosmetic / map access —
// nothing in here can touch stakes, odds or payouts.
import { DISTRICTS } from '../world/districts.js';

export const BALLS = [
  { id: 'classic', name: 'Classic Steel', price: 0, color: 0x566074, metal: 0.85, rough: 0.35, pattern: 'band', a: '#566074', b: '#6f7b91' },
  { id: 'bubblegum', name: 'Bubblegum', price: 100, color: 0xffffff, metal: 0.1, rough: 0.25, pattern: 'swirl', a: '#ff7ac3', b: '#ffd1ec' },
  { id: 'eight', name: 'Eight Ball', price: 200, color: 0xffffff, metal: 0.2, rough: 0.15, pattern: 'eight', a: '#15171c', b: '#ffffff' },
  { id: 'melon', name: 'Watermelon', price: 250, color: 0xffffff, metal: 0.0, rough: 0.45, pattern: 'stripes', a: '#2f9e44', b: '#8ce99a' },
  { id: 'lava', name: 'Molten Core', price: 400, color: 0xffffff, metal: 0.3, rough: 0.6, pattern: 'cracks', a: '#2a1410', b: '#ff7a18', emissive: true },
  { id: 'gold', name: 'Solid Gold', price: 800, color: 0xffc531, metal: 1, rough: 0.18, pattern: 'band', a: '#ffc531', b: '#ffe58a' },
  { id: 'disco', name: 'Disco Inferno', price: 1200, color: 0xffffff, metal: 1, rough: 0.12, pattern: 'tiles', a: '#cfd8ff', b: '#7c8cff', emissive: true },
];

export const PAINTS = [
  { id: 'yellow', name: 'Hazard Yellow', price: 0, color: 0xffc928 },
  { id: 'red', name: 'Fire Engine', price: 80, color: 0xff4d4d },
  { id: 'teal', name: 'Seafoam', price: 80, color: 0x22c9b6 },
  { id: 'pink', name: 'Hot Pink', price: 150, color: 0xff5fb2 },
  { id: 'white', name: 'Arctic', price: 200, color: 0xf4f6fb },
  { id: 'midnight', name: 'Midnight', price: 250, color: 0x2d3250 },
  { id: 'purple', name: 'Royal Purple', price: 350, color: 0x8b5cf6 },
];

export const TRAILS = [
  { id: 'none', name: 'No Trail', price: 0, colors: null },
  { id: 'dust', name: 'Dust Devil', price: 60, colors: [0xe8dcc8, 0xcfc3ae] },
  { id: 'sparkle', name: 'Stardust', price: 180, colors: [0xfff3a0, 0xffffff, 0x9be7ff], add: true },
  { id: 'fire', name: 'Afterburner', price: 320, colors: [0xff7a18, 0xffc531, 0xff3d3d], add: true },
  { id: 'rainbow', name: 'Rainbow Road', price: 600, colors: [0xff5d5d, 0xffb84d, 0xfff04f, 0x5dff8a, 0x4fc3ff, 0xb46bff], add: true },
];

export const AREAS = Object.values(DISTRICTS).filter((d) => d.price > 0).map((d) => ({ id: d.key, name: d.name, price: d.price, desc: d.tagline, color: d.accent }));

export const CATEGORIES = [
  { id: 'balls', name: 'Balls', items: BALLS, slot: 'ball' },
  { id: 'paints', name: 'Paint', items: PAINTS, slot: 'paint' },
  { id: 'trails', name: 'Trails', items: TRAILS, slot: 'trail' },
  { id: 'areas', name: 'Areas', items: AREAS, slot: null },
];

export const byId = (list, id) => list.find((i) => i.id === id) || list[0];

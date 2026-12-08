import { AppLanguage, GiftDef, Room } from '../types';

export const INDIAN_LANGUAGES: AppLanguage[] = [
  'Hindi',
  'Telugu',
  'Tamil',
  'Punjabi',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Kannada',
];

export const SAMPLE_ROOMS: Room[] = [
  { id: 'room-101', title: 'Midnight Music & Karaoke', lang: 'Hindi', host: 'Aarav', listeners: 142, category: 'Party' },
  { id: 'room-102', title: 'Ludo + Greedy Party', lang: 'Punjabi', host: 'Simran', listeners: 89, category: 'Game' },
  { id: 'room-103', title: 'PK Battle Arena (1v1)', lang: 'Hindi', host: 'Kabir', listeners: 310, category: 'PK' },
  { id: 'room-104', title: 'Chill Chai & Poetry', lang: 'Telugu', host: 'Riya', listeners: 64, category: 'Party' },
  { id: 'room-105', title: 'Kollywood Beats Night', lang: 'Tamil', host: 'Karthik', listeners: 118, category: 'Party' },
  { id: 'room-106', title: 'Mumbai Comedy Adda', lang: 'Marathi', host: 'Omkar', listeners: 75, category: 'Party' },
];

export const GIFTS_CATALOG: GiftDef[] = [
  { id: 1, name: 'Rose', tab: 'Popular', coinCost: 10, isLucky: false, maxMultiplier: 1 },
  { id: 2, name: 'Chai Cup', tab: 'Popular', coinCost: 25, isLucky: false, maxMultiplier: 1 },
  { id: 3, name: 'Heart Mic', tab: 'Popular', coinCost: 99, isLucky: false, maxMultiplier: 1 },
  { id: 4, name: 'Lucky Crown', tab: 'Lucky 2x-50x', coinCost: 100, isLucky: true, maxMultiplier: 50 },
  { id: 5, name: 'Lucky Diya', tab: 'Lucky 2x-50x', coinCost: 250, isLucky: true, maxMultiplier: 25 },
  { id: 6, name: 'Sports Car', tab: 'Luxury', coinCost: 2000, isLucky: false, maxMultiplier: 1 },
  { id: 7, name: 'Royal Castle', tab: 'Luxury', coinCost: 10000, isLucky: false, maxMultiplier: 1 },
  { id: 8, name: 'Golden Jet', tab: 'VIP', coinCost: 25000, isLucky: false, maxMultiplier: 1 },
];

export const PROFANITY_BLOCKLIST = ['spam', 'scam', 'abuse'];

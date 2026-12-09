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
  {
    id: 'room-107',
    title: 'Acoustic Guitar & Live Cam',
    lang: 'Hindi',
    host: 'Ananya',
    listeners: 268,
    category: 'Video',
    videoLayout: 'solo',
    coverImage: 'https://picsum.photos/seed/indigo-videolive-107/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-ananya',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-13',
      'https://i.pravatar.cc/100?u=spk-14',
    ],
  },
  {
    id: 'room-108',
    title: '4-Cam Late Night Hangout',
    lang: 'Punjabi',
    host: 'Zoya',
    listeners: 194,
    category: 'Video',
    videoLayout: 'grid',
    coverImage: 'https://picsum.photos/seed/indigo-videogrid-108/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-zoya',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-15',
      'https://i.pravatar.cc/100?u=spk-16',
    ],
  },
  {
    id: 'room-101',
    title: 'Midnight Music & Karaoke',
    lang: 'Hindi',
    host: 'Aarav',
    listeners: 142,
    category: 'Party',
    coverImage: 'https://picsum.photos/seed/indigo-karaoke-101/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-aarav',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-1',
      'https://i.pravatar.cc/100?u=spk-2',
    ],
  },
  {
    id: 'room-102',
    title: 'Ludo + Greedy Party',
    lang: 'Punjabi',
    host: 'Simran',
    listeners: 89,
    category: 'Game',
    coverImage: 'https://picsum.photos/seed/indigo-gaming-102/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-simran',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-3',
      'https://i.pravatar.cc/100?u=spk-4',
    ],
  },
  {
    id: 'room-103',
    title: 'PK Battle Arena (1v1)',
    lang: 'Hindi',
    host: 'Kabir',
    listeners: 310,
    category: 'PK',
    coverImage: 'https://picsum.photos/seed/indigo-arena-103/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-kabir',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-5',
      'https://i.pravatar.cc/100?u=spk-6',
    ],
  },
  {
    id: 'room-104',
    title: 'Chill Chai & Poetry',
    lang: 'Telugu',
    host: 'Riya',
    listeners: 64,
    category: 'Party',
    coverImage: 'https://picsum.photos/seed/indigo-poetry-104/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-riya',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-7',
      'https://i.pravatar.cc/100?u=spk-8',
    ],
  },
  {
    id: 'room-105',
    title: 'Kollywood Beats Night',
    lang: 'Tamil',
    host: 'Karthik',
    listeners: 118,
    category: 'Party',
    coverImage: 'https://picsum.photos/seed/indigo-beats-105/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-karthik',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-9',
      'https://i.pravatar.cc/100?u=spk-10',
    ],
  },
  {
    id: 'room-106',
    title: 'Mumbai Family Adda',
    lang: 'Marathi',
    host: 'Omkar',
    listeners: 75,
    category: 'Party',
    isFamilyOnly: true,
    coverImage: 'https://picsum.photos/seed/indigo-comedy-106/600/400',
    hostAvatar: 'https://i.pravatar.cc/150?u=indigo-omkar',
    speakerAvatars: [
      'https://i.pravatar.cc/100?u=spk-11',
      'https://i.pravatar.cc/100?u=spk-12',
    ],
  },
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

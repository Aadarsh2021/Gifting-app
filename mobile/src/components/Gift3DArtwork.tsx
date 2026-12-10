import React, { useId } from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

interface Props {
  giftId: number;
  size?: number;
}

export default function Gift3DArtwork({ giftId, size = 120 }: Props) {
  const rawId = useId();
  const uid = `g3d_${giftId}_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  switch (giftId) {
    // 1: 3D Velvet Crimson Rose
    case 1:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="45%" r="50%">
              <Stop offset="0%" stopColor="#FB7185" stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_petalBack`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#BE123C" />
              <Stop offset="100%" stopColor="#4C0519" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_petalMid`} x1="15%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0%" stopColor="#FB7185" />
              <Stop offset="55%" stopColor="#E11D48" />
              <Stop offset="100%" stopColor="#881337" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_petalTop`} x1="20%" y1="0%" x2="80%" y2="100%">
              <Stop offset="0%" stopColor="#FFE4E6" />
              <Stop offset="35%" stopColor="#F43F5E" />
              <Stop offset="100%" stopColor="#9F1239" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_stem`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#34D399" />
              <Stop offset="50%" stopColor="#059669" />
              <Stop offset="100%" stopColor="#064E3B" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="54" r="52" fill={`url(#${uid}_glow)`} />
          <Ellipse cx="60" cy="106" rx="22" ry="6" fill="#000000" opacity="0.35" />
          {/* 3D Stem + Leaves */}
          <Path d="M60 66 C59 80 61 92 58 103" stroke={`url(#${uid}_stem)`} strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <Path d="M59 83 C43 76 34 83 37 91 C46 94 55 89 59 83 Z" fill={`url(#${uid}_stem)`} />
          <Path d="M60 79 C76 70 86 77 83 86 C74 90 65 85 60 79 Z" fill={`url(#${uid}_stem)`} />
          {/* Calyx */}
          <Polygon points="44,62 60,72 76,62 60,66" fill="#10B981" />
          {/* Outer 3D Petals */}
          <Path d="M60 68 C30 66 24 38 42 26 C52 20 68 20 78 26 C96 38 90 66 60 68 Z" fill={`url(#${uid}_petalBack)`} />
          <Path d="M36 42 C28 24 46 16 60 22 C74 16 92 24 84 42 C82 57 71 65 60 65 C49 65 38 57 36 42 Z" fill={`url(#${uid}_petalMid)`} />
          {/* Inner Sculpted Swirl */}
          <Path d="M44 38 C42 24 56 18 66 23 C78 28 78 46 64 53 C52 58 45 48 44 38 Z" fill={`url(#${uid}_petalTop)`} />
          <Path d="M51 35 C52 26 65 25 68 33 C70 40 60 46 54 41 C51 39 50 37 51 35 Z" fill="#FFF1F2" opacity="0.38" />
          <Path d="M44 29 C50 22 64 21 71 27" stroke="#FFE4E6" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.8" />
          <Circle cx="49" cy="44" r="2.2" fill="#FFFFFF" opacity="0.85" />
        </Svg>
      );

    // 2: 3D Steaming Masala Chai Glass & Brass Saucer
    case 2:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="55%" r="48%">
              <Stop offset="0%" stopColor="#F59E0B" stopOpacity="0.42" />
              <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_saucer`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDE68A" />
              <Stop offset="55%" stopColor="#D97706" />
              <Stop offset="100%" stopColor="#78350F" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_chai`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDBA74" />
              <Stop offset="50%" stopColor="#C2410C" />
              <Stop offset="100%" stopColor="#7C2D12" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_glass`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
              <Stop offset="45%" stopColor="#FDE68A" stopOpacity="0.14" />
              <Stop offset="100%" stopColor="#92400E" stopOpacity="0.35" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="64" r="50" fill={`url(#${uid}_glow)`} />
          {/* 3D Brass Saucer */}
          <Ellipse cx="60" cy="98" rx="40" ry="11" fill="#451A03" opacity="0.6" />
          <Ellipse cx="60" cy="95" rx="38" ry="10" fill={`url(#${uid}_saucer)`} />
          <Ellipse cx="60" cy="93.5" rx="25" ry="5.5" fill="#92400E" opacity="0.55" />
          {/* 3D Glass Cup Body */}
          <Path d="M36 46 L42 90 C42 94 78 94 78 90 L84 46 Z" fill={`url(#${uid}_chai)`} />
          <Path d="M36 46 L42 90 C42 94 78 94 78 90 L84 46 Z" fill={`url(#${uid}_glass)`} />
          {/* Cup Handle */}
          <Path d="M82 54 C96 54 96 76 80 78" stroke={`url(#${uid}_saucer)`} strokeWidth="6" strokeLinecap="round" fill="none" />
          {/* Gold Rim & Tea Surface */}
          <Ellipse cx="60" cy="46" rx="24" ry="7.5" fill="#FDE68A" />
          <Ellipse cx="60" cy="47" rx="21.5" ry="5.8" fill="#B45309" />
          <Ellipse cx="57" cy="46.8" rx="14" ry="3.2" fill="#FED7AA" opacity="0.7" />
          {/* Glass Specular Streak */}
          <Path d="M43 53 L47 85" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" opacity="0.58" />
          {/* 3D Rising Steam Ribbons */}
          <Path d="M48 36 C43 29 53 23 49 15" stroke="#FEF3C7" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.82" />
          <Path d="M61 34 C56 26 66 20 62 11" stroke="#FDE68A" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.92" />
          <Path d="M73 36 C69 29 77 24 73 16" stroke="#FEF3C7" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.75" />
        </Svg>
      );

    // 3: 3D Neon Studio Heart Mic
    case 3:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="42%" r="50%">
              <Stop offset="0%" stopColor="#818CF8" stopOpacity="0.52" />
              <Stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_metal`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#E0E7FF" />
              <Stop offset="40%" stopColor="#6366F1" />
              <Stop offset="100%" stopColor="#1E1B4B" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_heart`} x1="15%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0%" stopColor="#FDE68A" />
              <Stop offset="35%" stopColor="#F472B6" />
              <Stop offset="100%" stopColor="#7C3AED" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="52" r="52" fill={`url(#${uid}_glow)`} />
          <Ellipse cx="60" cy="107" rx="24" ry="6" fill="#000000" opacity="0.38" />
          {/* 3D Base Stand */}
          <Ellipse cx="60" cy="102" rx="22" ry="6.5" fill={`url(#${uid}_metal)`} />
          <Rect x="56" y="74" width="8" height="28" rx="4" fill={`url(#${uid}_metal)`} />
          {/* Cradle Arc */}
          <Path d="M36 52 C36 72 84 72 84 52" stroke="#C7D2FE" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          {/* 3D Mic Capsule */}
          <Rect x="44" y="20" width="32" height="46" rx="16" fill={`url(#${uid}_metal)`} />
          <Rect x="47" y="23" width="26" height="24" rx="13" fill={`url(#${uid}_heart)`} />
          {/* Metallic Specular */}
          <Path d="M51 27 C49 34 49 48 51 58" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" fill="none" />
          {/* Glowing Heart Emblem */}
          <Path d="M60 44 C60 44 50 37 50 31 C50 27.5 53 25 56 25 C58 25 59.5 26.2 60 27.6 C60.5 26.2 62 25 64 25 C67 25 70 27.5 70 31 C70 37 60 44 60 44 Z" fill="#FFF1F2" />
          {/* Pulse Sound Waves */}
          <Path d="M27 36 C22 44 22 54 27 62" stroke="#A5B4FC" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.8" />
          <Path d="M93 36 C98 44 98 54 93 62" stroke="#F472B6" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.8" />
        </Svg>
      );

    // 4: 3D Royal Beveled Lucky Crown
    case 4:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.52" />
              <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_goldFront`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FEF08A" />
              <Stop offset="45%" stopColor="#F59E0B" />
              <Stop offset="100%" stopColor="#92400E" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_goldBack`} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#B45309" />
              <Stop offset="100%" stopColor="#451A03" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_ruby`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDA4AF" />
              <Stop offset="50%" stopColor="#E11D48" />
              <Stop offset="100%" stopColor="#4C0519" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="56" r="54" fill={`url(#${uid}_glow)`} />
          <Ellipse cx="60" cy="96" rx="34" ry="8" fill="#000000" opacity="0.38" />
          {/* Back Inner Crown Depth */}
          <Polygon points="24,78 32,38 48,54 60,28 72,54 88,38 96,78" fill={`url(#${uid}_goldBack)`} />
          {/* Front Beveled Gold Crown */}
          <Polygon points="20,82 18,40 42,58 60,26 78,58 102,40 100,82" fill={`url(#${uid}_goldFront)`} />
          {/* Lower 3D Band */}
          <Rect x="20" y="76" width="80" height="14" rx="7" fill={`url(#${uid}_goldFront)`} />
          <Rect x="24" y="79" width="72" height="3.5" rx="1.75" fill="#FEF9C3" opacity="0.68" />
          {/* Tip Orbs */}
          <Circle cx="18" cy="38" r="5" fill="#FEF08A" />
          <Circle cx="60" cy="24" r="6.5" fill="#FEF08A" />
          <Circle cx="102" cy="38" r="5" fill="#FEF08A" />
          {/* Faceted Gems */}
          <Polygon points="60,48 68,58 60,68 52,58" fill={`url(#${uid}_ruby)`} />
          <Circle cx="38" cy="65" r="4.5" fill="#38BDF8" />
          <Circle cx="82" cy="65" r="4.5" fill="#34D399" />
          <Circle cx="58" cy="55" r="2" fill="#FFFFFF" opacity="0.9" />
        </Svg>
      );

    // 5: 3D Festive Brass Lucky Diya
    case 5:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="42%" r="52%">
              <Stop offset="0%" stopColor="#F472B6" stopOpacity="0.45" />
              <Stop offset="55%" stopColor="#F59E0B" stopOpacity="0.24" />
              <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_flame`} x1="50%" y1="0%" x2="50%" y2="100%">
              <Stop offset="0%" stopColor="#FEF08A" />
              <Stop offset="50%" stopColor="#FB923C" />
              <Stop offset="100%" stopColor="#E11D48" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_brass`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDE68A" />
              <Stop offset="50%" stopColor="#D97706" />
              <Stop offset="100%" stopColor="#78350F" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="52" r="54" fill={`url(#${uid}_glow)`} />
          <Ellipse cx="60" cy="96" rx="34" ry="8" fill="#000000" opacity="0.4" />
          {/* 3D Brass Bowl */}
          <Path d="M22 68 C24 92 96 92 98 68 Z" fill={`url(#${uid}_brass)`} />
          <Ellipse cx="60" cy="68" rx="38" ry="12" fill="#FDE68A" />
          <Ellipse cx="60" cy="68.5" rx="32" ry="8.5" fill="#92400E" />
          {/* Decorative Rim Scallops */}
          <Circle cx="32" cy="76" r="3" fill="#FEF08A" opacity="0.85" />
          <Circle cx="46" cy="81" r="3" fill="#F472B6" />
          <Circle cx="60" cy="82.5" r="3.4" fill="#FEF08A" />
          <Circle cx="74" cy="81" r="3" fill="#F472B6" />
          <Circle cx="88" cy="76" r="3" fill="#FEF08A" opacity="0.85" />
          {/* 3D Layered Flame */}
          <Path d="M60 16 C75 34 75 56 60 66 C45 56 45 34 60 16 Z" fill={`url(#${uid}_flame)`} />
          <Path d="M60 30 C68 41 68 55 60 62 C52 55 52 41 60 30 Z" fill="#FEF9C3" />
          <Circle cx="60" cy="51" r="4" fill="#FFFFFF" opacity="0.9" />
        </Svg>
      );

    // 6: 3D Perspective Emerald Hypercar
    case 6:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="62%" r="52%">
              <Stop offset="0%" stopColor="#34D399" stopOpacity="0.48" />
              <Stop offset="100%" stopColor="#34D399" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_body`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#6EE7B7" />
              <Stop offset="45%" stopColor="#10B981" />
              <Stop offset="100%" stopColor="#064E3B" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_glass`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#E0F2FE" />
              <Stop offset="50%" stopColor="#38BDF8" />
              <Stop offset="100%" stopColor="#0F172A" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="64" r="54" fill={`url(#${uid}_glow)`} />
          {/* Neon Underglow */}
          <Ellipse cx="60" cy="88" rx="46" ry="9" fill="#34D399" opacity="0.35" />
          {/* Rear Spoiler */}
          <Polygon points="14,54 24,50 28,58 16,60" fill="#065F46" />
          {/* Main 3D Supercar Body */}
          <Path d="M14 70 L20 56 L42 52 L58 38 L86 42 L106 58 L108 72 C108 76 102 79 96 79 L22 79 C16 79 14 75 14 70 Z" fill={`url(#${uid}_body)`} />
          {/* Sculpted Side Air Intake */}
          <Polygon points="48,62 76,60 72,72 44,72" fill="#064E3B" opacity="0.7" />
          {/* Glossy Cockpit Windshield */}
          <Polygon points="44,53 59,41 82,44 92,55" fill={`url(#${uid}_glass)`} />
          <Path d="M52 49 L62 43 L74 45" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.78" fill="none" />
          {/* Twin LED Headlights */}
          <Polygon points="96,59 106,61 104,66 94,64" fill="#FEF08A" />
          <Polygon points="105,62 119,58 119,70 105,66" fill="#FEF08A" opacity="0.28" />
          {/* 3D Alloy Wheels */}
          <G>
            <Circle cx="34" cy="77" r="11" fill="#0F172A" />
            <Circle cx="34" cy="77" r="7" fill="#94A3B8" />
            <Circle cx="34" cy="77" r="3" fill="#34D399" />
            <Circle cx="86" cy="77" r="11" fill="#0F172A" />
            <Circle cx="86" cy="77" r="7" fill="#94A3B8" />
            <Circle cx="86" cy="77" r="3" fill="#34D399" />
          </G>
        </Svg>
      );

    // 7: 3D Grand Velvet / Royal Castle
    case 7:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="48%" r="54%">
              <Stop offset="0%" stopColor="#A78BFA" stopOpacity="0.52" />
              <Stop offset="100%" stopColor="#6D28D9" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_wall`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#EDE9FE" />
              <Stop offset="50%" stopColor="#A78BFA" />
              <Stop offset="100%" stopColor="#4C1D95" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_roof`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDE68A" />
              <Stop offset="55%" stopColor="#F59E0B" />
              <Stop offset="100%" stopColor="#92400E" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="56" r="56" fill={`url(#${uid}_glow)`} />
          <Ellipse cx="60" cy="103" rx="44" ry="8" fill="#000000" opacity="0.45" />
          {/* Side Towers */}
          <Rect x="20" y="54" width="16" height="44" rx="2" fill={`url(#${uid}_wall)`} />
          <Polygon points="17,54 28,32 39,54" fill={`url(#${uid}_roof)`} />
          <Rect x="84" y="54" width="16" height="44" rx="2" fill={`url(#${uid}_wall)`} />
          <Polygon points="81,54 92,32 103,54" fill={`url(#${uid}_roof)`} />
          {/* Main Central Keep */}
          <Rect x="36" y="42" width="48" height="56" rx="3" fill={`url(#${uid}_wall)`} />
          <Rect x="48" y="28" width="24" height="22" fill={`url(#${uid}_wall)`} />
          <Polygon points="44,28 60,10 76,28" fill={`url(#${uid}_roof)`} />
          {/* Castle Flag & Star */}
          <Circle cx="60" cy="9" r="3" fill="#FEF08A" />
          {/* Glowing Arched Gate */}
          <Path d="M51 98 L51 77 C51 70 69 70 69 77 L69 98 Z" fill="#FDE68A" />
          <Path d="M54 98 L54 79 C54 74 66 74 66 79 L66 98 Z" fill="#D97706" />
          {/* Illuminated Tower Windows */}
          <Rect x="25" y="64" width="6" height="9" rx="3" fill="#FEF08A" />
          <Rect x="89" y="64" width="6" height="9" rx="3" fill="#FEF08A" />
          <Rect x="56" y="42" width="8" height="12" rx="4" fill="#FEF08A" />
          <Rect x="43" y="58" width="7" height="10" rx="3.5" fill="#FEF08A" />
          <Rect x="70" y="58" width="7" height="10" rx="3.5" fill="#FEF08A" />
        </Svg>
      );

    // 8: 3D Supersonic Golden Private Jet
    case 8:
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id={`${uid}_glow`} cx="50%" cy="50%" r="54%">
              <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.54" />
              <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id={`${uid}_gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FEF9C3" />
              <Stop offset="45%" stopColor="#F59E0B" />
              <Stop offset="100%" stopColor="#78350F" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_wing`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FDE68A" />
              <Stop offset="100%" stopColor="#B45309" />
            </SvgLinearGradient>
            <SvgLinearGradient id={`${uid}_flame`} x1="100%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="45%" stopColor="#38BDF8" />
              <Stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </SvgLinearGradient>
          </Defs>
          <Circle cx="60" cy="58" r="54" fill={`url(#${uid}_glow)`} />
          {/* Twin Afterburner Flames */}
          <Polygon points="28,76 6,96 20,88 12,102 36,82" fill={`url(#${uid}_flame)`} />
          {/* Far Wing */}
          <Polygon points="44,50 34,20 56,42" fill={`url(#${uid}_wing)`} />
          {/* Tail Fin */}
          <Polygon points="24,62 16,38 36,56" fill={`url(#${uid}_wing)`} />
          {/* 3D Sculpted Gold Fuselage */}
          <Path d="M22 72 C34 54 64 36 104 28 C100 44 74 66 34 80 Z" fill={`url(#${uid}_gold)`} />
          {/* Cockpit Canopy Reflection */}
          <Path d="M74 39 C84 34 94 32 98 33 C92 40 82 44 74 39 Z" fill="#E0F2FE" />
          {/* Near Swept Delta Wing */}
          <Polygon points="48,64 78,94 86,88 64,56" fill={`url(#${uid}_gold)`} />
          <Path d="M36 67 C56 54 78 42 97 33" stroke="#FEF9C3" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85" />
        </Svg>
      );
  }
}

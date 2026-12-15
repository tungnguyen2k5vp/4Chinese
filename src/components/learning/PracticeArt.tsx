import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import type { SceneId } from '@/services/learning/interactive-content';
import { photoTopics } from '@/services/learning/photo-topics';
import { useTheme } from '@/theme/ThemeProvider';

export function PracticeArt({ scene, celebration = false, reaction }: { scene: SceneId; celebration?: boolean; reaction?: string }) {
  const topic = photoTopics.find(item => item.id === scene)!;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <Image accessible={false} source={topic.cards[0].image} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
    {celebration ? <CelebrationBurst key={reaction} /> : null}
  </View>;
}

function CelebrationBurst() {
  const reduced = useReducedMotion(), focused = useIsFocused();
  const [value] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const settle = () => { value.stopAnimation(); value.setValue(1); };
    settle();
    if (!reduced && focused && (!AppState.currentState || AppState.currentState === 'active')) {
      value.setValue(0);
      Animated.timing(value, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }).start();
    }
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') settle(); });
    return () => { sub.remove(); settle(); };
  }, [focused, reduced, value]);
  if (reduced) return null;
  return <View style={StyleSheet.absoluteFill}>{Array.from({ length: 14 }, (_, i) => <Animated.View key={i} style={{ position: 'absolute', left: `${15 + (i % 2) * 70}%`, top: '30%', width: 5, height: i % 3 ? 9 : 5, borderRadius: 2, backgroundColor: ['#DB9C50', '#60A689', '#BD91D4', '#DC8E84'][i % 4], opacity: value.interpolate({ inputRange: [0, 0.1, 0.6, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(i * 1.7) * 85] }) }, { translateY: value.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, -30 - (i % 4) * 12, 90] }) }, { rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${i % 2 ? 280 : -240}deg`] }) }] }} />)}</View>;
}

export function PracticeObject({ id }: { id: string }) {
  const t = useTheme(), ink = t.mode === 'dark' ? '#B6D4C9' : '#3D655B', peach = '#EBAE8B', lavender = '#AA97CB', mint = '#93BCA2';
  return <Svg width={36} height={36} viewBox="0 0 48 48">
    {['coffee', 'tea'].includes(id) ? <><Path d="M10 18H33V32Q32 41 22 41Q12 41 10 32Z" fill={id === 'tea' ? mint : peach} stroke={ink} strokeWidth="2" /><Path d="M34 21H38Q45 27 37 32H33M17 13Q13 9 18 5M26 13Q22 9 27 5" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" /><Ellipse cx="22" cy="18" rx="11" ry="3" fill={id === 'tea' ? '#D2C598' : '#976F55'} /></> :
    ['menu', 'book', 'chinese'].includes(id) ? <><Path d="M7 10Q15 7 24 13Q33 7 41 10V38Q33 35 24 41Q15 35 7 38Z" fill={id === 'menu' ? peach : lavender} stroke={ink} strokeWidth="2" strokeLinejoin="round" /><Path d="M24 13V40M12 18L19 19M12 24L19 25M29 19L36 18M29 25L36 24" stroke="#FFF7EC" strokeWidth="2" strokeLinecap="round" /></> :
    id === 'bread' ? <><Path d="M7 30Q5 21 14 15Q24 6 34 15Q45 21 41 31L37 37H12Z" fill="#DCAA64" stroke={ink} strokeWidth="2" /><Path d="M16 17L21 25M25 13L29 22M33 18L36 24" stroke="#FFF0CF" strokeWidth="3" strokeLinecap="round" /></> :
    id === 'apple' ? <><Path d="M24 15C9 4 2 25 14 39Q20 45 24 40Q29 45 35 39C47 25 40 4 24 15Z" fill="#D87D71" stroke={ink} strokeWidth="2" /><Path d="M24 14V5Q32 3 35 7Q30 14 24 11" fill={mint} stroke={ink} strokeWidth="2" /></> :
    id === 'banana' ? <Path d="M9 11Q13 34 34 24L40 18Q38 39 21 40Q3 36 5 17Z" fill="#E6C765" stroke={ink} strokeWidth="2" /> :
    id === 'watermelon' ? <><Path d="M5 16H43Q39 42 24 43Q9 42 5 16Z" fill={mint} stroke={ink} strokeWidth="2" /><Path d="M9 18H39Q34 37 24 38Q14 36 9 18Z" fill="#D67F77" /><Path d="M16 24L17 28M24 29V33M32 24L31 28" stroke={ink} strokeWidth="2" strokeLinecap="round" /></> :
    id === 'pen' ? <><Path d="M10 39L13 30L34 6Q39 4 42 10L21 35Z" fill={lavender} stroke={ink} strokeWidth="2" /><Path d="M13 30L21 35M32 9L39 15M10 39L16 37" stroke={ink} strokeWidth="2" /></> :
    ['bag', 'luggage'].includes(id) ? <><Rect x="10" y="15" width="28" height="27" rx="5" fill={lavender} stroke={ink} strokeWidth="2" /><Path d="M18 16V8H30V16M17 24V35M31 24V35" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" /></> :
    ['money', 'price', 'ticket'].includes(id) ? <><Rect x="5" y="13" width="38" height="23" rx="5" fill={id === 'ticket' ? peach : mint} stroke={ink} strokeWidth="2" /><Circle cx="22" cy="24" r="6" fill="#FFF0D9" /><Path d="M35 18V31M10 18V31" stroke={ink} strokeWidth="2" strokeDasharray="2 2" /></> :
    id === 'clock' ? <><Circle cx="24" cy="24" r="18" fill="#FFF0D9" stroke={ink} strokeWidth="3" /><Path d="M24 12V24L32 29" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" /></> :
    id === 'train' ? <><Rect x="9" y="5" width="30" height="34" rx="8" fill={lavender} stroke={ink} strokeWidth="2" /><Rect x="14" y="11" width="20" height="12" rx="3" fill="#FFF0D9" /><Circle cx="16" cy="31" r="3" fill={peach} /><Circle cx="32" cy="31" r="3" fill={peach} /><Path d="M15 40L11 46M33 40L37 46" stroke={ink} strokeWidth="3" /></> :
    id === 'exit' ? <><Rect x="9" y="5" width="26" height="37" rx="3" fill={mint} stroke={ink} strokeWidth="2" /><Path d="M21 23H43L36 17M43 23L36 30" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" /></> :
    id === 'desk' ? <><Rect x="4" y="16" width="40" height="8" rx="3" fill={peach} stroke={ink} strokeWidth="2" /><Path d="M10 25V41M38 25V41" stroke={ink} strokeWidth="4" strokeLinecap="round" /></> : <><Circle cx="24" cy="15" r="10" fill={peach} stroke={ink} strokeWidth="2" /><Path d="M8 43V35Q9 23 24 26Q39 23 40 35V43Z" fill={mint} stroke={ink} strokeWidth="2" /><Path d="M19 15H20M28 15H29M21 20Q24 23 27 20" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" /></>}
  </Svg>;
}

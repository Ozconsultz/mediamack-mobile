import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme';

const icons = {
  index: { active: 'home', inactive: 'home-outline' },
  reviews: { active: 'star', inactive: 'star-outline' },
  site: { active: 'compass', inactive: 'compass-outline' },
  bookmarks: { active: 'bookmark', inactive: 'bookmark-outline' },
  profile: { active: 'person', inactive: 'person-outline' },
} as const;

export default function TabLayout() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 56 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
          elevation: 10,
          shadowColor: '#000000',
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -3 },
        },
        tabBarItemStyle: { paddingVertical: 2 },
        tabBarIconStyle: { marginBottom: 2 },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('index') }} />
      <Tabs.Screen name="reviews" options={{ title: 'Reviews', tabBarIcon: icon('reviews') }} />
      <Tabs.Screen name="site" options={{ title: 'Gistwheel', tabBarIcon: icon('site') }} />
      <Tabs.Screen name="bookmarks" options={{ title: 'Saved', tabBarIcon: icon('bookmarks') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('profile') }} />
    </Tabs>
  );
}

function icon(name: keyof typeof icons) {
  return ({ focused, color, size }: { focused: boolean; color: any; size: number }) => (
    <Ionicons
      name={focused ? icons[name].active : icons[name].inactive}
      size={size}
      color={String(color)}
    />
  );
}

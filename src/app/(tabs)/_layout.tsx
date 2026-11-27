import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';

const icons = {
  index: { active: 'home', inactive: 'home-outline' },
  reviews: { active: 'star', inactive: 'star-outline' },
  site: { active: 'globe', inactive: 'globe-outline' },
  bookmarks: { active: 'bookmark', inactive: 'bookmark-outline' },
  profile: { active: 'person', inactive: 'person-outline' },
} as const;

export default function TabLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          height: 62,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('index') }} />
      <Tabs.Screen name="reviews" options={{ title: 'Reviews', tabBarIcon: icon('reviews') }} />
      <Tabs.Screen name="site" options={{ title: 'Site', tabBarIcon: icon('site') }} />
      <Tabs.Screen name="bookmarks" options={{ title: 'Saved', tabBarIcon: icon('bookmarks') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('profile') }} />
    </Tabs>
  );
}

function icon(name: keyof typeof icons) {
  return ({ focused, color, size }: { focused: boolean; color: any; size: number }) => (
    <Ionicons name={focused ? icons[name].active : icons[name].inactive} size={size} color={color} />
  );
}

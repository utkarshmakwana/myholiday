import React, { useEffect } from 'react';
import { BackHandler, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { AppProvider, TabId, useApp } from './src/state/AppContext';
import { AUTH_SCREENS, OnboardingScreen, SplashScreen, STACK_SCREENS, TAB_SCREENS } from './src/screens';
import { C } from './src/theme';
import { ICONS } from './src/components/ui';
import { TKey } from './src/i18n';

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const TABS: { id: TabId; icon: string; label: TKey }[] = [
  { id: 'home', icon: ICONS.home, label: 'home' },
  { id: 'explore', icon: ICONS.explore, label: 'explore' },
  { id: 'holidays', icon: ICONS.holidays, label: 'myHolidays' },
  { id: 'membership', icon: ICONS.card, label: 'membership' },
  { id: 'profile', icon: ICONS.profile, label: 'profile' },
];

function Shell() {
  const { phase, tab, setTab, stack, goBack, t } = useApp();

  // Android hardware back button walks the in-app stack before leaving the app
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => goBack());
    return () => sub.remove();
  }, [goBack]);

  if (phase === 'splash') return <SplashScreen />;

  const top = stack[stack.length - 1];
  let Body: React.ComponentType<{ params?: any }>;
  if (phase === 'onboarding') Body = OnboardingScreen;
  else if (phase === 'auth') Body = (top && AUTH_SCREENS[top.name]) || AUTH_SCREENS.Login;
  else Body = (top && STACK_SCREENS[top.name]) || TAB_SCREENS[tab];

  const showTabs = phase === 'app' && !top;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.primaryDark }} />
      <View style={{ flex: 1 }}>
        <Body key={top?.key || `${phase}-${tab}`} params={top?.params} />
      </View>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: C.white }}>
        {showTabs ? (
          <View style={styles.tabBar}>
            {TABS.map((x) => {
              const active = tab === x.id;
              return (
                <TouchableOpacity key={x.id} onPress={() => setTab(x.id)} style={styles.tabItem} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                  <View style={[styles.tabIconWrap, active && { backgroundColor: C.primarySoft }]}>
                    <Text style={[styles.tabIcon, !active && { opacity: 0.55 }]}>{x.icon}</Text>
                  </View>
                  <Text style={[styles.tabLabel, active && { color: C.primary }]} numberOfLines={1}>
                    {t(x.label)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  tabBar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 6, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: 'center', gap: 2 },
  tabIconWrap: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 999 },
  tabIcon: { fontSize: 18 },
  tabLabel: { fontSize: 10.5, fontWeight: '800', color: C.muted },
});

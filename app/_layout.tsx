import '../src/styles/global.css';
import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/store/AppContext';
import { PinLockAndOnboardingGate } from '../src/components/PinLockAndOnboardingGate';
import { ReminderEngine } from '../src/components/ReminderEngine';
import { ThemeSync } from '../src/theme/ThemeSync';
import { ConfirmProvider, ToastProvider } from '../src/ui';

const MODALS = [
  'nofap',
  'why-i-started',
  'manifestation',
  'bible',
  'weekly-review',
  'focus',
  'goals',
  'journal',
  'settings',
  'past-self',
  'through-years',
  'gratitude',
  'vision',
  'fitness',
  'ai-assistant',
  'notifications',
  'yearly-review',
  'search',
];

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemeSync />
        <StatusBar style="light" />
        <ToastProvider>
          <ConfirmProvider>
            <PinLockAndOnboardingGate>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: 'transparent' },
                  animation: 'fade',
                  animationDuration: 160,
                }}
              >
                <Stack.Screen name="(tabs)" />
                {MODALS.map((name) => (
                  <Stack.Screen
                    key={name}
                    name={`modals/${name}`}
                    options={{ presentation: 'transparentModal', animation: 'fade' }}
                  />
                ))}
              </Stack>
              <ReminderEngine />
            </PinLockAndOnboardingGate>
          </ConfirmProvider>
        </ToastProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

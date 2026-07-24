import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LibraryProvider } from './src/context/LibraryContext';
import LibraryScreen from './src/screens/LibraryScreen';
import PlayerScreen from './src/screens/PlayerScreen';
import AdjustmentsScreen from './src/screens/AdjustmentsScreen';
import MiniPlayer from './src/components/MiniPlayer';
import { navigationRef, subscribeToNavigationTarget } from './src/navigation/RootNavigation';

const Stack = createNativeStackNavigator();

export default function App() {
  const [currentRoute, setCurrentRoute] = useState('Library');
  const [pendingRoute, setPendingRoute] = useState(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const pendingRouteTimeoutRef = useRef(null);
  const transitionTimeoutRef = useRef(null);

  useEffect(() => {
    const unsubscribe = subscribeToNavigationTarget((routeName) => {
      if (pendingRouteTimeoutRef.current) {
        clearTimeout(pendingRouteTimeoutRef.current);
      }
      setPendingRoute(routeName);
    });

    return () => {
      if (pendingRouteTimeoutRef.current) {
        clearTimeout(pendingRouteTimeoutRef.current);
      }
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
      unsubscribe();
    };
  }, []);

  function syncCurrentRoute() {
    setCurrentRoute(navigationRef.getCurrentRoute()?.name);
    if (pendingRouteTimeoutRef.current) {
      clearTimeout(pendingRouteTimeoutRef.current);
    }
    pendingRouteTimeoutRef.current = setTimeout(() => {
      setPendingRoute(null);
      pendingRouteTimeoutRef.current = null;
    }, 700);
  }

  function handleTransitionStart() {
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }
    setIsTransitioning(true);
    transitionTimeoutRef.current = setTimeout(() => {
      setIsTransitioning(false);
      transitionTimeoutRef.current = null;
    }, 900);
  }

  function handleTransitionEnd() {
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }
    transitionTimeoutRef.current = setTimeout(() => {
      setIsTransitioning(false);
      transitionTimeoutRef.current = null;
    }, 80);
  }

  const shouldShowMiniPlayer = currentRoute !== 'Player' && pendingRoute !== 'Player' && !isTransitioning;

  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <View style={styles.root}>
          <NavigationContainer
            ref={navigationRef}
            onReady={syncCurrentRoute}
            onStateChange={syncCurrentRoute}
          >
            <Stack.Navigator
              screenListeners={{
                transitionStart: handleTransitionStart,
                transitionEnd: handleTransitionEnd,
              }}
              screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }}
            >
              <Stack.Screen name="Library" component={LibraryScreen} />
              <Stack.Screen name="Player" component={PlayerScreen} />
              <Stack.Screen name="Adjustments" component={AdjustmentsScreen} options={{ presentation: 'modal' }} />
            </Stack.Navigator>
          </NavigationContainer>

          {shouldShowMiniPlayer && (
            <View style={styles.miniPlayerOverlay}>
              <MiniPlayer />
            </View>
          )}
        </View>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  miniPlayerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
});

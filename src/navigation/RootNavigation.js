import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();
const targetRouteListeners = new Set();

export function subscribeToNavigationTarget(listener) {
  targetRouteListeners.add(listener);
  return () => targetRouteListeners.delete(listener);
}

function notifyNavigationTarget(name) {
  targetRouteListeners.forEach((listener) => listener(name));
}

export function navigate(name, params) {
  notifyNavigationTarget(name);
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  }
}

export function getCurrentRouteName() {
  if (navigationRef.isReady()) {
    return navigationRef.getCurrentRoute()?.name;
  }
  return null;
}

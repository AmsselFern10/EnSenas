jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View, Text, Pressable } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
      Text,
      createAnimatedComponent: (Comp) => Comp,
    },
    View,
    Text,
    Pressable,
    Easing: {
      bezier: () => (v) => v,
      out: (fn) => fn,
      inOut: (fn) => fn,
      cubic: (v) => v,
    },
    useReducedMotion: () => false,
    useSharedValue: (initial) => ({
      value: initial,
      get: () => initial,
      set: () => {},
    }),
    useAnimatedStyle: (fn) => fn(),
    withTiming: (toValue) => toValue,
    withDelay: (_delay, next) => next,
    withSequence: (...vals) => vals[vals.length - 1],
  };
});

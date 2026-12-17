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

jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    VideoView: (props) => React.createElement(View, props),
    useVideoPlayer: (_source, setup) => {
      const player = {
        loop: false,
        muted: false,
        playbackRate: 1.0,
        play: jest.fn(),
        pause: jest.fn(),
      };
      if (typeof setup === 'function') setup(player);
      return player;
    },
  };
});
